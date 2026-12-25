import type { ExitReason, SetupRecord, SwingCard, SwingSetupId } from "@/lib/swing/types";

export type PaperTradeStatus =
  /** Recorded; the next open has not happened yet. */
  | "waiting"
  | "open"
  /** The next open was outside the plan, so nothing was bought. */
  | "skipped"
  | "finished"
  /** The ending could not be worked out. Left out of every total. */
  | "unresolved";

export type PaperTradeReason = ExitReason | "above_limit" | "below_stop" | "prices_missing" | "rules_changed";

/** Everything about a logged trade that can change after it is recorded. Prices are in signal-day terms. */
export interface TradeProgress {
  status: PaperTradeStatus;
  reason: PaperTradeReason | null;
  entryDate: string | null;
  entry: number | null;
  lastDate: string | null;
  lastClose: number | null;
  daysHeld: number;
  exitPrice: number | null;
  closedOn: string | null;
  returnPct: number | null;
  missingDay: string | null;
  priceFactor: number;
}

export interface PaperTrade extends SwingCard, TradeProgress {
  /** Null until saved. */
  id: number | null;
  rulesVersion: string;
  recordedLate: boolean;
  earningsKnown: boolean;
  holdPct: number | null;
}

export interface PaperRun {
  sessionDate: string;
  rulesVersion: string;
  missingSymbols: string[];
  checkedLate: boolean;
}

export interface OptionQuote {
  sessionDate: string;
  bid: number;
  ask: number;
}

export interface LoggedTrade extends PaperTrade {
  /** Real quotes from the evening the setup appeared, the latest evening, and the evening the trade ended. */
  optionQuotes: { signal: OptionQuote | null; latest: OptionQuote | null; exit: OptionQuote | null };
  /** Bought at the real ask and sold at the real bid. Null when either quote is missing. */
  optionReturnPct: number | null;
}

export interface SetupProgress {
  finished: number;
  skipped: number;
  /** Null until there are enough trades and weeks to judge. */
  result: { record: SetupRecord; optionTrades: number; optionReturnPct: number | null } | null;
}

export type PaperLogResponse =
  | { state: "not_set_up" }
  | {
      state: "ready";
      rulesVersion: string;
      /** First and last market day checked with the current rules. */
      startedOn: string | null;
      lastSession: string | null;
      sessions: number;
      /** Finished trades per setup, and market days, before any total is shown. */
      needed: { trades: number; sessions: number };
      /** True when a market day has gone by without the job running. */
      behind: boolean;
      incompleteDays: Array<{ date: string; symbols: string[]; wholeDay: boolean }>;
      trades: LoggedTrade[];
      setups: Record<SwingSetupId, SetupProgress>;
    };
