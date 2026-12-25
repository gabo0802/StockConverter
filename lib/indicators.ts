import type { ChartAnnotation, EnrichedCandle, PriceCandle } from "@/lib/types";

export function sanitizeCandles(candles: Array<Partial<PriceCandle> & { time: string }>): PriceCandle[] {
  return candles
    .filter((candle) =>
      [candle.open, candle.high, candle.low, candle.close, candle.volume].every(
        (value) => typeof value === "number" && Number.isFinite(value),
      ),
    )
    .map((candle) => ({
      time: candle.time,
      open: candle.open as number,
      high: candle.high as number,
      low: candle.low as number,
      close: candle.close as number,
      volume: candle.volume as number,
    }));
}

const NEW_YORK_TIME = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  minute: "numeric",
  hour12: false,
});
const NEW_YORK_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Candle timestamps repeat constantly and time zone formatting is slow, so remember them. */
function memoizeByTimestamp<T>(compute: (dateString: string) => T): (dateString: string) => T {
  const seen = new Map<string, T>();
  return (dateString) => {
    const known = seen.get(dateString);
    if (known !== undefined) {
      return known;
    }
    if (seen.size >= 20_000) {
      seen.clear();
    }
    const value = compute(dateString);
    seen.set(dateString, value);
    return value;
  };
}

const getNewYorkParts = memoizeByTimestamp((dateString) => {
  const parts = NEW_YORK_TIME.formatToParts(new Date(dateString));
  const hour = Number.parseInt(parts.find((part) => part.type === "hour")?.value ?? "0", 10);
  const minute = Number.parseInt(parts.find((part) => part.type === "minute")?.value ?? "0", 10);
  return { hour, minute, minutesOfDay: hour * 60 + minute };
});

export function isRegularMarketHour(dateString: string): boolean {
  const { minutesOfDay } = getNewYorkParts(dateString);
  return minutesOfDay >= 570 && minutesOfDay < 960;
}

const MARKET_CLOSE_MINUTES = 16 * 60;

/** Minutes after midnight (New York) when an hourly bar closes. */
export function hourlyBarCloseMinutes(barStart: string): number {
  return Math.min(getNewYorkParts(barStart).minutesOfDay + 60, MARKET_CLOSE_MINUTES);
}

/**
 * Yahoo stamps each hourly bar with its start time and returns the current
 * bar while it is still forming. A bar ends one hour after it starts, or at
 * the 4:00 PM close for the final 3:30 PM bar. Drops the latest bar if it has
 * not ended yet, so rules never judge a candle that can still change.
 */
export function dropFormingHourlyCandle<T extends PriceCandle>(
  candles: T[],
  now: number = Date.now(),
): { candles: T[]; droppedForming: boolean } {
  const last = candles.at(-1);
  if (!last) {
    return { candles, droppedForming: false };
  }

  const start = new Date(last.time).getTime();
  const minutesToClose = MARKET_CLOSE_MINUTES - getNewYorkParts(last.time).minutesOfDay;
  const barMinutes = Math.max(0, Math.min(60, minutesToClose));
  const end = start + barMinutes * 60 * 1000;

  if (end > now) {
    return { candles: candles.slice(0, -1), droppedForming: true };
  }
  return { candles, droppedForming: false };
}

/** Drops today's daily bar until the 4:00 PM close, because it can still change. */
export function dropFormingDailyCandle<T extends PriceCandle>(candles: T[], now: number = Date.now()): T[] {
  const last = candles.at(-1);
  const current = new Date(now).toISOString();
  const forming =
    last !== undefined &&
    getNewYorkDateKey(last.time) === getNewYorkDateKey(current) &&
    getNewYorkParts(current).minutesOfDay < MARKET_CLOSE_MINUTES;
  return forming ? candles.slice(0, -1) : candles;
}

function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

/** Bigger than this from one close to the next is only believed if it sticks. */
const SUSPICIOUS_JUMP_PCT = 0.15;
const ROUND_TRIP_TOLERANCE_PCT = 0.03;
const MAX_WICK_PCT = 0.35;

/**
 * Removes bad prints without removing real moves. Earnings gaps of 15-40% are
 * genuine and matter most to a swing trader, so size alone never disqualifies
 * a candle. Only two shapes do: a wick far beyond the candle's own body, and a
 * jump that is fully undone by the very next candle.
 */
export function cleanMarketCandles(
  candles: PriceCandle[],
  options?: { regularHoursOnly?: boolean; rangeThresholdPct?: number },
): { candles: PriceCandle[]; removedExtendedHours: number; removedSuspicious: number } {
  const regularHoursOnly = options?.regularHoursOnly ?? false;
  const rangeThresholdPct = options?.rangeThresholdPct ?? 0.18;
  const inSession = regularHoursOnly ? candles.filter((candle) => isRegularMarketHour(candle.time)) : candles;

  const rangePcts = inSession
    .map((candle) => (candle.close > 0 ? (candle.high - candle.low) / candle.close : 0))
    .filter((value) => Number.isFinite(value) && value > 0);
  const maxWickPct = Math.min(Math.max(rangeThresholdPct, median(rangePcts) * 6), MAX_WICK_PCT);

  const filtered = inSession.filter((candle, index) => {
    const bodyTop = Math.max(candle.open, candle.close);
    const bodyBottom = Math.min(candle.open, candle.close);
    if (candle.low <= 0 || candle.high < bodyTop || candle.low > bodyBottom) {
      return false;
    }

    const upperWickPct = (candle.high - bodyTop) / bodyTop;
    const lowerWickPct = (bodyBottom - candle.low) / bodyBottom;
    if (upperWickPct > maxWickPct || lowerWickPct > maxWickPct) {
      return false;
    }

    const previous = inSession[index - 1];
    const next = inSession[index + 1];
    if (!previous || !next) {
      return true;
    }
    const jumped = Math.abs(candle.close / previous.close - 1) > SUSPICIOUS_JUMP_PCT;
    const undone = Math.abs(next.open / previous.close - 1) < ROUND_TRIP_TOLERANCE_PCT;
    return !(jumped && undone);
  });

  return {
    candles: filtered,
    removedExtendedHours: candles.length - inSession.length,
    removedSuspicious: inSession.length - filtered.length,
  };
}

/** Yahoo sometimes ends a session with a zero-volume closing print. */
export function dropTrailingEmptyCandles<T extends PriceCandle>(candles: T[]): T[] {
  let end = candles.length;
  while (end > 0 && candles[end - 1].volume === 0) {
    end -= 1;
  }
  return end === candles.length ? candles : candles.slice(0, end);
}

/** Average true range: how far the price normally travels in one candle. */
export function averageTrueRange(candles: PriceCandle[], period = 14): Array<number | null> {
  const trueRanges = candles.map((candle, index) => {
    const previousClose = candles[index - 1]?.close ?? candle.close;
    return Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previousClose),
      Math.abs(candle.low - previousClose),
    );
  });
  return simpleMovingAverage(trueRanges, period);
}

/** Wilder RSI. Null until there are enough candles. */
export function relativeStrengthIndex(values: number[], period: number): Array<number | null> {
  const result: Array<number | null> = Array(values.length).fill(null);
  let averageGain = 0;
  let averageLoss = 0;
  for (let index = 1; index < values.length; index += 1) {
    const change = values[index] - values[index - 1];
    const weight = Math.min(index, period);
    averageGain += (Math.max(change, 0) - averageGain) / weight;
    averageLoss += (Math.max(-change, 0) - averageLoss) / weight;
    if (index >= period) {
      const total = averageGain + averageLoss;
      result[index] = total === 0 ? 50 : (100 * averageGain) / total;
    }
  }
  return result;
}

export function simpleMovingAverage(values: number[], period: number): Array<number | null> {
  const result: Array<number | null> = Array(values.length).fill(null);
  let running = 0;

  for (let index = 0; index < values.length; index += 1) {
    running += values[index];

    if (index >= period) {
      running -= values[index - period];
    }

    if (index >= period - 1) {
      result[index] = running / period;
    }
  }

  return result;
}

export function enrichCandles(candles: PriceCandle[]): EnrichedCandle[] {
  const closes = candles.map((candle) => candle.close);
  const ma20 = simpleMovingAverage(closes, 20);
  const ma40 = simpleMovingAverage(closes, 40);
  const ma100 = simpleMovingAverage(closes, 100);
  const ma200 = simpleMovingAverage(closes, 200);

  return candles.map((candle, index) => ({
    ...candle,
    ma20: ma20[index],
    ma40: ma40[index],
    ma100: ma100[index],
    ma200: ma200[index],
  }));
}

/**
 * Average volume of earlier candles in the same hour of the day. The opening
 * hour always trades far more than midday, so comparing across hours would
 * flag every open as a spike and never flag lunchtime.
 */
export function averageSameHourVolume(candles: PriceCandle[], target: PriceCandle, length = 20): number {
  const hour = getNewYorkParts(target.time).minutesOfDay;
  return averageVolume(
    candles.filter((candle) => candle.time < target.time && getNewYorkParts(candle.time).minutesOfDay === hour),
    length,
  );
}

export function averageVolume(candles: PriceCandle[], length = 20): number {
  const slice = candles.filter((candle) => candle.volume > 0).slice(-length);
  if (slice.length === 0) {
    return 0;
  }

  return slice.reduce((sum, candle) => sum + candle.volume, 0) / slice.length;
}

export function pctDistance(price: number, anchor: number): number {
  return Math.abs(price - anchor) / anchor;
}

export function isNearLevel(price: number, anchor: number, tolerancePct: number): boolean {
  return pctDistance(price, anchor) <= tolerancePct;
}

export function classifyDrop(currentClose: number, referenceClose: number, regularDrop: number, strongDrop: number) {
  const dropPoints = referenceClose - currentClose;

  if (dropPoints >= strongDrop) {
    return { dropPoints, kind: "strong" as const };
  }

  if (dropPoints >= regularDrop) {
    return { dropPoints, kind: "regular" as const };
  }

  return { dropPoints, kind: "none" as const };
}

export function isBullishCandle(candle: PriceCandle): boolean {
  return candle.close > candle.open && candle.close >= candle.low + (candle.high - candle.low) * 0.55;
}

export function isHammerCandle(candle: PriceCandle): boolean {
  const body = Math.abs(candle.close - candle.open);
  const lowerWick = Math.min(candle.open, candle.close) - candle.low;
  const upperWick = candle.high - Math.max(candle.open, candle.close);
  return lowerWick > body * 1.8 && upperWick <= Math.max(body, 0.15);
}

export function getNewYorkHour(dateString: string): number {
  return getNewYorkParts(dateString).hour;
}

export const getNewYorkDateKey = memoizeByTimestamp((dateString) => NEW_YORK_DATE.format(new Date(dateString)));

export function projectTrendLine(fromIndex: number, fromValue: number, toIndex: number, toValue: number, targetIndex: number) {
  if (toIndex === fromIndex) {
    return toValue;
  }

  const slope = (toValue - fromValue) / (toIndex - fromIndex);
  return fromValue + slope * (targetIndex - fromIndex);
}

export function findDescendingResistance(candles: PriceCandle[]) {
  if (candles.length < 8) {
    return null;
  }
  const startIndex = 0;
  const window = candles;
  const latestIndex = candles.length - 1;
  const pivotIndexes: number[] = [];

  for (let index = 1; index < window.length - 1; index += 1) {
    const previous = window[index - 1];
    const current = window[index];
    const next = window[index + 1];

    if (current.high >= previous.high && current.high >= next.high) {
      pivotIndexes.push(index);
    }
  }

  if (pivotIndexes.length < 2) {
    const midpoint = Math.floor(window.length / 2);
    const firstHalf = window.slice(0, midpoint);
    const secondHalf = window.slice(midpoint, window.length - 1);

    if (firstHalf.length === 0 || secondHalf.length === 0) {
      return null;
    }

    let peakA = 0;
    let peakB = 0;

    firstHalf.forEach((candle, index) => {
      if (candle.high >= firstHalf[peakA].high) {
        peakA = index;
      }
    });

    secondHalf.forEach((candle, index) => {
      if (candle.high >= secondHalf[peakB].high) {
        peakB = index;
      }
    });

    const absoluteA = startIndex + peakA;
    const absoluteB = startIndex + midpoint + peakB;

    if (candles[absoluteB].high >= candles[absoluteA].high) {
      return null;
    }

    const projected = projectTrendLine(
      absoluteA,
      candles[absoluteA].high,
      absoluteB,
      candles[absoluteB].high,
      latestIndex,
    );

    return {
      from: { time: candles[absoluteA].time, value: candles[absoluteA].high },
      to: { time: candles[latestIndex].time, value: projected },
      resistanceAtLatest: projected,
    };
  }

  let bestMatch:
    | {
        absoluteA: number;
        absoluteB: number;
        projected: number;
        penetrationCount: number;
      }
    | null = null;

  for (let right = pivotIndexes.length - 1; right >= 1; right -= 1) {
    for (let left = right - 1; left >= 0; left -= 1) {
      const absoluteA = startIndex + pivotIndexes[left];
      const absoluteB = startIndex + pivotIndexes[right];
      const highA = candles[absoluteA].high;
      const highB = candles[absoluteB].high;

      if (highB >= highA) {
        continue;
      }

      const projected = projectTrendLine(
        absoluteA,
        highA,
        absoluteB,
        highB,
        latestIndex,
      );
      const tolerance = projected * 0.0035;
      let penetrationCount = 0;

      for (let index = absoluteA + 1; index < latestIndex; index += 1) {
        const projectedAtIndex = projectTrendLine(
          absoluteA,
          highA,
          absoluteB,
          highB,
          index,
        );

        if (candles[index].high > projectedAtIndex + tolerance) {
          penetrationCount += 1;
        }
      }

      if (penetrationCount > 1) {
        continue;
      }

      bestMatch = {
        absoluteA,
        absoluteB,
        projected,
        penetrationCount,
      };
      break;
    }

    if (bestMatch) {
      break;
    }
  }

  if (!bestMatch) {
    return null;
  }

  return {
    from: {
      time: candles[bestMatch.absoluteA].time,
      value: candles[bestMatch.absoluteA].high,
    },
    to: { time: candles[latestIndex].time, value: bestMatch.projected },
    resistanceAtLatest: bestMatch.projected,
  };
}

export function findRecentSwingLow(candles: PriceCandle[], length = 24): { time: string; value: number } | null {
  const slice = candles.slice(-length);
  if (slice.length === 0) {
    return null;
  }

  let chosen = slice[0];
  for (const candle of slice) {
    if (candle.low <= chosen.low) {
      chosen = candle;
    }
  }

  return { time: chosen.time, value: chosen.low };
}

export function countSupportTouches(candles: EnrichedCandle[], support: number, tolerancePct: number): number {
  return candles.filter((candle) => isNearLevel(candle.low, support, tolerancePct)).length;
}

export function createHorizontalLine(id: string, label: string, value: number, color: string): ChartAnnotation {
  return {
    id,
    type: "horizontalLine",
    label,
    color,
    value,
  };
}

export function createTrendLine(
  id: string,
  label: string,
  points: [{ time: string; value: number }, { time: string; value: number }],
  color: string,
): ChartAnnotation {
  return {
    id,
    type: "trendLine",
    label,
    color,
    points,
  };
}

export function isBearishCandle(candle: PriceCandle): boolean {
  return candle.close < candle.open && candle.open - candle.close >= (candle.high - candle.low) * 0.55;
}

export function isBearishEngulfing(previous: PriceCandle, current: PriceCandle): boolean {
  return isBullishCandle(previous) && isBearishCandle(current) && current.open >= previous.close && current.close <= previous.open && current.open > current.close;
}

export function findAscendingSupport(candles: PriceCandle[]) {
  if (candles.length < 8) {
    return null;
  }

  const startIndex = 0;
  const window = candles;
  const latestIndex = candles.length - 1;
  const pivotIndexes: number[] = [];

  for (let index = 1; index < window.length - 1; index += 1) {
    const previous = window[index - 1];
    const current = window[index];
    const next = window[index + 1];

    if (current.low <= previous.low && current.low <= next.low) {
      pivotIndexes.push(index);
    }
  }

  if (pivotIndexes.length < 2) {
    const midpoint = Math.floor(window.length / 2);
    const firstHalf = window.slice(0, midpoint);
    const secondHalf = window.slice(midpoint, window.length - 1);

    if (firstHalf.length === 0 || secondHalf.length === 0) {
      return null;
    }

    let troughA = 0;
    let troughB = 0;

    firstHalf.forEach((candle, index) => {
      if (candle.low <= firstHalf[troughA].low) {
        troughA = index;
      }
    });

    secondHalf.forEach((candle, index) => {
      if (candle.low <= secondHalf[troughB].low) {
        troughB = index;
      }
    });

    const absoluteA = startIndex + troughA;
    const absoluteB = startIndex + midpoint + troughB;

    if (candles[absoluteB].low <= candles[absoluteA].low) {
      return null;
    }

    const projected = projectTrendLine(
      absoluteA,
      candles[absoluteA].low,
      absoluteB,
      candles[absoluteB].low,
      latestIndex,
    );

    return {
      from: { time: candles[absoluteA].time, value: candles[absoluteA].low },
      to: { time: candles[latestIndex].time, value: projected },
      supportAtLatest: projected,
    };
  }

  let bestMatch:
    | {
        absoluteA: number;
        absoluteB: number;
        projected: number;
        penetrationCount: number;
      }
    | null = null;

  for (let right = pivotIndexes.length - 1; right >= 1; right -= 1) {
    for (let left = right - 1; left >= 0; left -= 1) {
      const absoluteA = startIndex + pivotIndexes[left];
      const absoluteB = startIndex + pivotIndexes[right];
      const lowA = candles[absoluteA].low;
      const lowB = candles[absoluteB].low;

      if (lowB <= lowA) {
        continue;
      }

      const projected = projectTrendLine(
        absoluteA,
        lowA,
        absoluteB,
        lowB,
        latestIndex,
      );
      const tolerance = projected * 0.0035;
      let penetrationCount = 0;

      for (let index = absoluteA + 1; index < latestIndex; index += 1) {
        const projectedAtIndex = projectTrendLine(
          absoluteA,
          lowA,
          absoluteB,
          lowB,
          index,
        );

        if (candles[index].low < projectedAtIndex - tolerance) {
          penetrationCount += 1;
        }
      }

      if (penetrationCount > 1) {
        continue;
      }

      bestMatch = {
        absoluteA,
        absoluteB,
        projected,
        penetrationCount,
      };
      break;
    }

    if (bestMatch) {
      break;
    }
  }

  if (!bestMatch) {
    return null;
  }

  return {
    from: {
      time: candles[bestMatch.absoluteA].time,
      value: candles[bestMatch.absoluteA].low,
    },
    to: { time: candles[latestIndex].time, value: bestMatch.projected },
    supportAtLatest: bestMatch.projected,
  };
}

export function createMarker(id: string, label: string, point: { time: string; value: number }, color: string): ChartAnnotation {
  return {
    id,
    type: "marker",
    label,
    color,
    point,
  };
}
