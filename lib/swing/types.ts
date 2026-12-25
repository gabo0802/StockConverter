import type { PriceCandle } from "@/lib/types";

export type SwingSetupId = "trend_dip" | "big_gap_up";

export type SwingCheckId =
  | "above_200"
  | "rising_trend"
  | "sharp_dip"
  | "big_gap"
  | "held_gains"
  | "heavy_volume";

export interface SwingCheck {
  id: SwingCheckId;
  passed: boolean;
  /** The number behind the check: RSI, gap in ATRs, volume multiple, or a price level. */
  value: number;
}

/** Daily candles with everything the setups need, computed once. */
export interface DailySeries {
  candles: PriceCandle[];
  sma50: Array<number | null>;
  sma200: Array<number | null>;
  atr: Array<number | null>;
  rsi2: Array<number | null>;
  /** Average volume of the 20 candles before this one. */
  usualVolume: Array<number | null>;
}

export interface TradePlan {
  signalClose: number;
  /** Skip the trade if it opens above this: too much of the move is gone. */
  maxEntry: number;
  stop: number;
  target: number;
}

export type ExitReason = "stop" | "target" | "time";

export interface SimulatedTrade {
  setupId: SwingSetupId;
  signalIndex: number;
  entryIndex: number;
  plan: TradePlan;
  entry: number;
  /** Null while the trade is still running at the end of the data. */
  exit: { index: number; price: number; reason: ExitReason } | null;
}

/**
 * "promising" clears the usual 95% bar. "edge" needs about 99.7%, because after
 * trying many rules one of them clears 95% by luck.
 */
export type Verdict = "edge" | "promising" | "unproven" | "loses" | "too_few";

export interface SetupRecord {
  signals: number;
  symbols: number;
  from: string;
  to: string;
  winRatePct: number;
  avgReturnPct: number;
  /** Average return beyond simply holding the same stock for the same number of days. */
  edgePct: number;
  edgeLowPct: number;
  edgeHighPct: number;
  verdict: Verdict;
}

export interface SwingSetupRecord extends SetupRecord {
  avgDaysHeld: number;
  worstReturnPct: number;
  /** Modelled, not historical option prices. */
  modelledOptionReturnPct: number;
  modelledOptionWinRatePct: number;
}

/** Implied volatility compared with how much the stock moved over the past year. */
export type OptionPricing = "cheap" | "normal" | "expensive";

export interface OptionIdea {
  expiration: string;
  strike: number;
  /** Midpoint of bid and ask, per share. */
  mid: number;
  spreadPct: number;
  openInterest: number;
  impliedVolatility: number;
  /** 1 means options price in exactly the stock's usual movement. */
  volatilityRatio: number;
  pricing: OptionPricing;
  /** Dollars one contract gains when the stock rises $1. */
  delta: number;
  /** Dollars one contract loses per calendar day if nothing else changes. */
  thetaPerDay: number;
  breakeven: number;
  costPerContract: number;
  /** Estimated profit or loss per contract about a week in, with volatility unchanged. */
  profitAtTarget: number;
  lossAtStop: number;
}

export type SwingWarning = "earnings_before_exit" | "expensive_options" | "wide_spread" | "thin_options" | "no_option_quote";

export interface SwingCard {
  symbol: string;
  displayName: string;
  setupId: SwingSetupId;
  signalDate: string;
  exitDate: string;
  plan: TradePlan;
  checks: SwingCheck[];
  option: OptionIdea | null;
  nextEarnings: string | null;
  warnings: SwingWarning[];
}

export interface OpenSwingTrade {
  symbol: string;
  setupId: SwingSetupId;
  entryDate: string;
  exitDate: string;
  dayNumber: number;
  entry: number;
  lastClose: number;
  returnPct: number;
  stop: number;
  target: number;
}

export interface SwingBoardResponse {
  /** Date of the last completed daily candle. */
  asOf: string;
  symbolsScanned: number;
  failedSymbols: string[];
  cards: SwingCard[];
  openTrades: OpenSwingTrade[];
  generatedAt: string;
}
