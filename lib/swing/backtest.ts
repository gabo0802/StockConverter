import { enrichCandles, getNewYorkDateKey } from "@/lib/indicators";
import { buildMarketContext, evaluateStrategies } from "@/lib/strategy-engine";
import { callPrice, realizedVolatility, TARGET_DAYS_TO_EXPIRY } from "@/lib/swing/options";
import { buildDailySeries, HOLD_DAYS, simulateSetup } from "@/lib/swing/setups";
import type { SetupRecord, SwingSetupId, SwingSetupRecord, Verdict } from "@/lib/swing/types";
import type { PriceCandle, StrategyDirection, StrategyId } from "@/lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Slippage per side when trading the shares. */
const SHARE_COST = 0.0005;
/** Half the bid-ask spread per side when trading the option. */
const OPTION_COST = 0.02;
/** Options usually trade a little above the stock's recent volatility. */
const VOLATILITY_PREMIUM = 1.1;
export const MIN_SIGNALS_FOR_VERDICT = 30;
const USUAL_BAR = 1.96;
const STRICT_BAR = 3;
const HOURLY_WINDOW_MS = 75 * DAY_MS;

export interface Outcome {
  symbol: string;
  date: string;
  returnPct: number;
  edgePct: number;
}

export interface SwingOutcome extends Outcome {
  daysHeld: number;
  optionReturnPct: number;
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Result of buying and selling the shares, after slippage. */
export function shareReturnPct(entry: number, exit: number): number {
  return 100 * ((exit * (1 - SHARE_COST)) / (entry * (1 + SHARE_COST)) - 1);
}

/** What just holding the stock earns in `days` sessions, at its average pace over the whole period. */
export function holdReturnPct(period: PriceCandle[], days: number): number {
  const dailyDrift = (period[period.length - 1].close / period[0].close) ** (1 / (period.length - 1)) - 1;
  return 100 * ((1 + dailyDrift) ** days - 1);
}

/**
 * Average edge and its standard error. Signals in the same two weeks tend to win or
 * lose together, so they are grouped instead of counted as independent proof.
 */
function edgeRange(outcomes: Outcome[]): { edge: number; error: number } {
  const edge = mean(outcomes.map((outcome) => outcome.edgePct));
  const groups = new Map<number, number>();
  for (const outcome of outcomes) {
    const group = Math.floor(Date.parse(outcome.date) / (14 * DAY_MS));
    groups.set(group, (groups.get(group) ?? 0) + outcome.edgePct - edge);
  }
  const count = groups.size;
  const squares = [...groups.values()].reduce((sum, value) => sum + value * value, 0);
  const error = count > 1 ? Math.sqrt((squares * count) / (count - 1)) / outcomes.length : Number.POSITIVE_INFINITY;
  return { edge, error };
}

export function summarize(outcomes: Outcome[]): SetupRecord | null {
  if (outcomes.length === 0) {
    return null;
  }
  const { edge, error } = edgeRange(outcomes);
  const low = edge - USUAL_BAR * error;
  const high = edge + USUAL_BAR * error;
  const dates = outcomes.map((outcome) => outcome.date).sort();
  let verdict: Verdict = "unproven";
  if (outcomes.length < MIN_SIGNALS_FOR_VERDICT) {
    verdict = "too_few";
  } else if (edge > STRICT_BAR * error) {
    verdict = "edge";
  } else if (low > 0) {
    verdict = "promising";
  } else if (high < 0) {
    verdict = "loses";
  }
  const finite = (value: number) => (Number.isFinite(value) ? value : 0);
  return {
    signals: outcomes.length,
    symbols: new Set(outcomes.map((outcome) => outcome.symbol)).size,
    from: dates[0],
    to: dates[dates.length - 1],
    winRatePct: 100 * mean(outcomes.map((outcome) => (outcome.returnPct > 0 ? 1 : 0))),
    avgReturnPct: mean(outcomes.map((outcome) => outcome.returnPct)),
    edgePct: edge,
    edgeLowPct: finite(low),
    edgeHighPct: finite(high),
    verdict,
  };
}

export function summarizeSwing(outcomes: SwingOutcome[]): SwingSetupRecord | null {
  const record = summarize(outcomes);
  return (
    record && {
      ...record,
      avgDaysHeld: mean(outcomes.map((outcome) => outcome.daysHeld)),
      worstReturnPct: Math.min(...outcomes.map((outcome) => outcome.returnPct)),
      modelledOptionReturnPct: mean(outcomes.map((outcome) => outcome.optionReturnPct)),
      modelledOptionWinRatePct: 100 * mean(outcomes.map((outcome) => (outcome.optionReturnPct > 0 ? 1 : 0))),
    }
  );
}

/** Closed trades for one symbol, using the same rules and exits as the live card. */
export function backtestSwing(symbol: string, candles: PriceCandle[], setupId: SwingSetupId): SwingOutcome[] {
  // Skip the year the 200-day average and yearly volatility need to warm up.
  const firstIndex = 252;
  if (candles.length <= firstIndex + HOLD_DAYS) {
    return [];
  }
  const eligible = candles.slice(firstIndex);

  return simulateSetup(setupId, buildDailySeries(candles)).flatMap((trade) => {
    if (!trade.exit || trade.signalIndex < firstIndex) {
      return [];
    }
    const { entry, exit, entryIndex, signalIndex } = trade;
    const daysHeld = exit.index - entryIndex + 1;
    const returnPct = shareReturnPct(entry, exit.price);
    const holdPct = holdReturnPct(eligible, daysHeld);

    const volatility =
      (VOLATILITY_PREMIUM *
        (realizedVolatility(candles, signalIndex, 20) + realizedVolatility(candles, signalIndex, 252))) /
      2;
    const calendarDays = (Date.parse(candles[exit.index].time) - Date.parse(candles[entryIndex].time)) / DAY_MS;
    const paid = callPrice(entry, entry, TARGET_DAYS_TO_EXPIRY, volatility) * (1 + OPTION_COST);
    const received =
      callPrice(exit.price, entry, TARGET_DAYS_TO_EXPIRY - calendarDays, volatility) * (1 - OPTION_COST);

    return [
      {
        symbol,
        date: getNewYorkDateKey(candles[signalIndex].time),
        returnPct,
        edgePct: returnPct - holdPct,
        daysHeld,
        optionReturnPct: 100 * (received / paid - 1),
      },
    ];
  });
}

export interface HourlyOutcome extends Outcome {
  strategyId: StrategyId;
  direction: StrategyDirection;
}

/** Replays the hourly board bar by bar and measures the next 10 trading days. */
export function backtestHourly(symbol: string, hourlyCandles: PriceCandle[], dailyCandles: PriceCandle[]): HourlyOutcome[] {
  const hourly = enrichCandles(hourlyCandles);
  const daily = enrichCandles(dailyCandles);
  const dayKeys = hourly.map((candle) => getNewYorkDateKey(candle.time));
  const sessions = [...new Set(dayKeys)];
  const sessionNumber = new Map(sessions.map((key, index) => [key, index]));
  const lastBarOf = new Map(dayKeys.map((key, index) => [key, index]));
  const firstBarOf = new Map<string, number>();
  dayKeys.forEach((key, index) => {
    if (!firstBarOf.has(key)) {
      firstBarOf.set(key, index);
    }
  });
  const dailyIndex = new Map(daily.map((candle, index) => [getNewYorkDateKey(candle.time), index]));
  const times = hourly.map((candle) => Date.parse(candle.time));

  const signals: Array<Omit<HourlyOutcome, "edgePct">> = [];
  const everyMove: number[] = [];
  const lastSignal = new Map<StrategyId, number>();
  let windowStart = 0;

  for (let index = 0; index < hourly.length; index += 1) {
    while (times[index] - times[windowStart] > HOURLY_WINDOW_MS) {
      windowStart += 1;
    }
    const key = dayKeys[index];
    const session = sessionNumber.get(key) ?? 0;
    const today = dailyIndex.get(key);
    const exitKey = sessions[session + HOLD_DAYS];
    if (times[index] - times[0] < HOURLY_WINDOW_MS || today === undefined || today < 200 || !exitKey) {
      continue;
    }

    // Rebuild today's daily candle from the hours seen so far, so nothing leaks in from later in the day.
    const seen = hourly.slice(firstBarOf.get(key), index + 1);
    const close = hourly[index].close;
    const averageWithToday = (period: number) =>
      (daily.slice(today - period + 1, today).reduce((sum, candle) => sum + candle.close, 0) + close) / period;
    const partialDay = {
      ...daily[today],
      open: seen[0].open,
      high: Math.max(...seen.map((candle) => candle.high)),
      low: Math.min(...seen.map((candle) => candle.low)),
      close,
      ma100: averageWithToday(100),
      ma200: averageWithToday(200),
    };

    const move = 100 * (hourly[lastBarOf.get(exitKey) as number].close / close - 1);
    everyMove.push(move);
    const context = buildMarketContext({
      symbol,
      displayName: symbol,
      hourly: hourly.slice(windowStart, index + 1),
      daily: [...daily.slice(Math.max(0, today - 251), today), partialDay],
    });
    for (const strategy of evaluateStrategies(context)) {
      const previous = lastSignal.get(strategy.strategyId);
      if (!strategy.matched || (previous !== undefined && session - previous < HOLD_DAYS)) {
        continue;
      }
      lastSignal.set(strategy.strategyId, session);
      signals.push({
        symbol,
        date: key,
        strategyId: strategy.strategyId,
        direction: strategy.direction,
        returnPct: strategy.direction === "call" ? move : -move,
      });
    }
  }

  const usualMove = everyMove.length > 0 ? mean(everyMove) : 0;
  return signals.map((signal) => ({
    ...signal,
    edgePct: signal.returnPct - (signal.direction === "call" ? usualMove : -usualMove),
  }));
}
