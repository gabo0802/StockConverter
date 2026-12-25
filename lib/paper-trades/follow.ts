import { shareReturnPct } from "@/lib/swing/backtest";
import { followPlan, HOLD_DAYS, whySkipped } from "@/lib/swing/setups";
import type { TradePlan } from "@/lib/swing/types";
import type { TradeProgress } from "@/lib/paper-trades/types";
import type { PriceCandle } from "@/lib/types";

/** Yahoo rescales old prices after a split. Smaller differences are ordinary corrections. */
const SPLIT_THRESHOLD = 0.05;
/** Sessions to keep hoping for a missing price after the trade should have ended. */
const GIVE_UP_AFTER_SESSIONS = HOLD_DAYS + 5;

export const WAITING: TradeProgress = {
  status: "waiting",
  reason: null,
  entryDate: null,
  entry: null,
  lastDate: null,
  lastClose: null,
  daysHeld: 0,
  exitPrice: null,
  closedOn: null,
  returnPct: null,
  missingDay: null,
  priceFactor: 1,
};

/**
 * Where a logged trade stands, worked out from scratch each time so repeating it is harmless.
 * `sessions` are the market days so far, oldest first. The trade stops at the first day
 * without a price, because what happened that day is unknown.
 */
export function followTrade(
  signal: { signalDate: string; plan: TradePlan },
  candlesByDate: ReadonlyMap<string, PriceCandle>,
  sessions: string[],
): TradeProgress {
  const { signalDate, plan } = signal;
  const since = sessions.filter((date) => date > signalDate);
  const signalCandle = candlesByDate.get(signalDate);
  const ratio = signalCandle ? signalCandle.close / plan.signalClose : 1;
  const priceFactor = Math.abs(ratio - 1) > SPLIT_THRESHOLD ? ratio : 1;

  const firstGap = signalCandle ? since.findIndex((date) => !candlesByDate.has(date)) : since.length > 0 ? 0 : -1;
  const known = firstGap === -1 ? since : since.slice(0, firstGap);
  const candles = known.map((date) => {
    const candle = candlesByDate.get(date) as PriceCandle;
    return {
      ...candle,
      open: candle.open / priceFactor,
      high: candle.high / priceFactor,
      low: candle.low / priceFactor,
      close: candle.close / priceFactor,
    };
  });

  // Without the signal day's price a split could go unnoticed, so nothing after it can be trusted.
  const missingDay = firstGap === -1 ? null : signalCandle ? since[firstGap] : signalDate;
  const givenUp = missingDay !== null && since.length >= GIVE_UP_AFTER_SESSIONS;
  const gap: Partial<TradeProgress> = givenUp
    ? { status: "unresolved", reason: "prices_missing", missingDay, closedOn: since[since.length - 1] }
    : { missingDay };
  if (candles.length === 0) {
    return { ...WAITING, priceFactor, ...gap };
  }

  const entry = candles[0].open;
  const skipped = whySkipped(entry, plan);
  if (skipped) {
    return { ...WAITING, status: "skipped", reason: skipped, entryDate: known[0], entry, closedOn: known[0], priceFactor };
  }

  const exit = followPlan(candles, 0, plan);
  const lastIndex = exit?.index ?? candles.length - 1;
  const progress: TradeProgress = {
    ...WAITING,
    status: "open",
    entryDate: known[0],
    entry,
    lastDate: known[lastIndex],
    lastClose: candles[lastIndex].close,
    daysHeld: lastIndex + 1,
    returnPct: shareReturnPct(entry, exit?.price ?? candles[lastIndex].close),
    priceFactor,
  };
  if (exit) {
    return { ...progress, status: "finished", reason: exit.reason, exitPrice: exit.price, closedOn: known[lastIndex] };
  }
  return { ...progress, ...gap, ...(givenUp ? { returnPct: null } : {}) };
}
