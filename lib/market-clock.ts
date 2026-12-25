import { addTradingDays, isTradingDay } from "@/lib/swing/calendar";

const OPEN_MINUTES = 9 * 60 + 30;
const CLOSE_MINUTES = 16 * 60;
/** Yahoo can take a while to publish the final daily candle. */
const DATA_GRACE_MINUTES = 2 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;

const NEW_YORK = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export type MarketPhase = "closed_day" | "before_open" | "open" | "after_close";

export interface MarketClock {
  /** Today in New York. */
  today: string;
  phase: MarketPhase;
  /** The day whose close brings the next check. */
  nextCheck: string;
}

function newYorkNow(now: number): { dateKey: string; minutes: number } {
  const parts = Object.fromEntries(NEW_YORK.formatToParts(new Date(now)).map((part) => [part.type, part.value]));
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function shiftDay(dateKey: string, days: number): string {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Early closes before holidays are treated as normal days. */
export function readMarketClock(now: number): MarketClock {
  const { dateKey, minutes } = newYorkNow(now);
  if (!isTradingDay(dateKey)) {
    return { today: dateKey, phase: "closed_day", nextCheck: addTradingDays(dateKey, 1) };
  }
  if (minutes < CLOSE_MINUTES) {
    return { today: dateKey, phase: minutes < OPEN_MINUTES ? "before_open" : "open", nextCheck: dateKey };
  }
  return { today: dateKey, phase: "after_close", nextCheck: addTradingDays(dateKey, 1) };
}

/** The close the board should already include. An older `asOf` means the data is stale. */
export function expectedClose(now: number): string {
  const { dateKey, minutes } = newYorkNow(now);
  let day = minutes >= CLOSE_MINUTES + DATA_GRACE_MINUTES ? dateKey : shiftDay(dateKey, -1);
  while (!isTradingDay(day)) {
    day = shiftDay(day, -1);
  }
  return day;
}

/** Trading days after `from`, up to and including `to`. */
export function tradingDaysBetween(from: string, to: string): number {
  let count = 0;
  for (let day = shiftDay(from, 1); day <= to; day = shiftDay(day, 1)) {
    count += isTradingDay(day) ? 1 : 0;
  }
  return count;
}

/** Monday to Friday between two dates, market holidays included. */
export function weekdaysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = shiftDay(day, 1)) {
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      days.push(day);
    }
  }
  return days;
}
