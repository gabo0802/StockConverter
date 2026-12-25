import type { StrategyDirection, StrategyId, TickerProfile } from "@/lib/types";

export const DISCLAIMER =
  "Educational use only. This app summarizes a rule-based interpretation of the Cardona guide and is not financial advice.";

export const STRATEGY_LABELS: Record<StrategyId, string> = {
  pm40_hour: "PM 40 en Hora",
  bear_channel: "Canal Bajista",
  regular_or_strong_drop: "Caida Regular/Fuerte",
  strong_floor: "Piso Fuerte",
  first_gap_up: "Primer Gap al Alza",
  put_first_red_10am: "Primera Vela Roja 10am",
  put_bear_channel: "PUT Canal Bajista",
};

export const STRATEGY_DIRECTIONS: Record<StrategyId, StrategyDirection> = {
  pm40_hour: "call",
  bear_channel: "call",
  regular_or_strong_drop: "call",
  strong_floor: "call",
  first_gap_up: "call",
  put_first_red_10am: "put",
  put_bear_channel: "put",
};

/**
 * Drop sizes are multiples of the ticker's own average daily range (ATR). The
 * guide's 2.5 and 5.5 SPY points equal about 0.5 and 1.1 ATR at 2023-24 prices.
 */
export const DEFAULT_TICKER_PROFILE: TickerProfile = {
  symbol: "SPY",
  nearMaTolerancePct: 0.006,
  supportTolerancePct: 0.008,
  regularDropAtr: 0.5,
  strongDropAtr: 1.1,
  elevatedVolumeMultiplier: 1.35,
  gapThresholdPct: 0.0025,
};

export const CHART_WINDOW = 90;

/** Hourly bars used to detect a recent descending channel ceiling. */
export const CHANNEL_LOOKBACK = 16;
