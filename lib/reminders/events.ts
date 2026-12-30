import type { StoredTrade } from "@/lib/paper-trades/store";
import { addTradingDays } from "@/lib/swing/calendar";

export type EventKind =
  /** Triggered at today's close; the buy is the next open. */
  | "new"
  /** The next market day is the last one to sell on. */
  | "due"
  /** Reached its stop, target or sell-by date, or can no longer be followed. */
  | "ended";

export interface TradeEvent {
  kind: EventKind;
  trade: StoredTrade;
}

/** How long an ending stays news, so one failed evening does not lose it. */
const ENDED_NEWS_DAYS = 5;

function eventFor(trade: StoredTrade, today: string): EventKind | null {
  switch (trade.status) {
    case "waiting":
      // A setup found late has already missed its open, so there is nothing left to act on.
      return trade.signalDate === today ? "new" : null;
    case "open":
      return trade.exitDate <= addTradingDays(today, 1) ? "due" : null;
    case "finished":
    case "unresolved":
      return trade.closedOn && addTradingDays(trade.closedOn, ENDED_NEWS_DAYS) >= today ? "ended" : null;
    case "skipped":
      return null;
  }
}

const ORDER: EventKind[] = ["due", "ended", "new"];

/** Everything worth an email after today's close, sales first. */
export function findEvents(trades: StoredTrade[], today: string): TradeEvent[] {
  return trades
    .flatMap((trade) => {
      const kind = eventFor(trade, today);
      return kind ? [{ kind, trade }] : [];
    })
    .sort((left, right) => ORDER.indexOf(left.kind) - ORDER.indexOf(right.kind) || left.trade.id - right.trade.id);
}
