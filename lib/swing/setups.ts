import { averageTrueRange, relativeStrengthIndex, simpleMovingAverage } from "@/lib/indicators";
import type { DailySeries, SimulatedTrade, SwingCheck, SwingSetupId, TradePlan } from "@/lib/swing/types";
import type { PriceCandle } from "@/lib/types";

/*
 * The live board and the backtest both run this file. Changing a number here
 * changes the strategy, so run `npm run backtest` afterwards to refresh the
 * records shown next to each setup, and raise RULES_VERSION so the paper-trade
 * log keeps results from the old rules apart.
 */
export const RULES_VERSION = "1";
export const HOLD_DAYS = 10;
const STOP_ATR = 2;
const TARGET_ATR = 3;
const MAX_CHASE_ATR = 0.5;
const DIP_RSI = 10;
const GAP_ATR = 1.5;
const GAP_VOLUME_MULTIPLE = 2;

export const SWING_SETUP_IDS: SwingSetupId[] = ["trend_dip", "big_gap_up"];

export function buildDailySeries(candles: PriceCandle[]): DailySeries {
  const closes = candles.map((candle) => candle.close);
  const averageVolume = simpleMovingAverage(candles.map((candle) => candle.volume), 20);
  return {
    candles,
    sma50: simpleMovingAverage(closes, 50),
    sma200: simpleMovingAverage(closes, 200),
    atr: averageTrueRange(candles),
    rsi2: relativeStrengthIndex(closes, 2),
    usualVolume: candles.map((_, index) => averageVolume[index - 1] ?? null),
  };
}

/** The setup's rules at one candle, or null when there is not enough history. */
export function checkSetup(setupId: SwingSetupId, series: DailySeries, index: number): SwingCheck[] | null {
  const candle = series.candles[index];
  const previous = series.candles[index - 1];
  const sma50 = series.sma50[index];
  const sma200 = series.sma200[index];
  if (!candle || !previous || sma50 === null || sma200 === null) {
    return null;
  }

  if (setupId === "trend_dip") {
    const rsi = series.rsi2[index] ?? 100;
    return [
      { id: "above_200", passed: candle.close > sma200, value: sma200 },
      { id: "rising_trend", passed: sma50 > sma200, value: sma50 },
      { id: "sharp_dip", passed: rsi < DIP_RSI, value: rsi },
    ];
  }

  // Measured against the range before the gap, which would otherwise inflate it.
  const atrBefore = series.atr[index - 1];
  const usualVolume = series.usualVolume[index];
  if (!atrBefore || !usualVolume) {
    return null;
  }
  const gap = (candle.open - previous.close) / atrBefore;
  const volumeMultiple = candle.volume / usualVolume;
  return [
    { id: "big_gap", passed: gap >= GAP_ATR, value: gap },
    { id: "held_gains", passed: candle.close > candle.open, value: candle.open },
    { id: "heavy_volume", passed: volumeMultiple >= GAP_VOLUME_MULTIPLE, value: volumeMultiple },
  ];
}

export function planTrade(series: DailySeries, index: number): TradePlan | null {
  const atr = series.atr[index];
  if (!atr) {
    return null;
  }
  const signalClose = series.candles[index].close;
  return {
    signalClose,
    maxEntry: signalClose + MAX_CHASE_ATR * atr,
    stop: signalClose - STOP_ATR * atr,
    target: signalClose + TARGET_ATR * atr,
  };
}

/** Why the card says not to buy at this open, or null when it is a buy. */
export function whySkipped(open: number, plan: TradePlan): "above_limit" | "below_stop" | null {
  if (open > plan.maxEntry) {
    return "above_limit";
  }
  return open <= plan.stop ? "below_stop" : null;
}

/** Follows the card's instructions exactly: buy the next open, then stop, target or day 10. */
export function followPlan(candles: PriceCandle[], entryIndex: number, plan: TradePlan): SimulatedTrade["exit"] {
  const lastIndex = entryIndex + HOLD_DAYS - 1;
  for (let index = entryIndex; index <= lastIndex && index < candles.length; index += 1) {
    const { open, high, low, close } = candles[index];
    // When both levels are touched in one day the order is unknown, so assume the worse one.
    if (low <= plan.stop) {
      return { index, price: Math.min(open, plan.stop), reason: "stop" };
    }
    if (high >= plan.target) {
      return { index, price: Math.max(open, plan.target), reason: "target" };
    }
    if (index === lastIndex) {
      return { index, price: close, reason: "time" };
    }
  }
  return null;
}

/** Every trade the setup would have taken, one at a time per symbol. */
export function simulateSetup(setupId: SwingSetupId, series: DailySeries): SimulatedTrade[] {
  const { candles } = series;
  const trades: SimulatedTrade[] = [];
  let index = 0;
  while (index < candles.length - 1) {
    const plan = checkSetup(setupId, series, index)?.every((check) => check.passed) ? planTrade(series, index) : null;
    const entryIndex = index + 1;
    const entry = candles[entryIndex].open;
    if (!plan || whySkipped(entry, plan)) {
      index += 1;
      continue;
    }
    const exit = followPlan(candles, entryIndex, plan);
    trades.push({ setupId, signalIndex: index, entryIndex, plan, entry, exit });
    if (!exit) {
      break;
    }
    index = exit.index;
  }
  return trades;
}
