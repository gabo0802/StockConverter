import type { StoredTrade } from "@/lib/paper-trades/store";
import { WAITING } from "@/lib/paper-trades/follow";
import type { TradeEvent } from "@/lib/reminders/events";
import { shiftDay } from "@/lib/market-clock";
import { addTradingDays, isTradingDay } from "@/lib/swing/calendar";
import { HOLD_DAYS, RULES_VERSION } from "@/lib/swing/setups";

/** Made-up trades, one of each kind, for the test email. `today` is the evening it is sent. */
export function sampleEvents(today: string): TradeEvent[] {
  const daysAgo = (count: number) => {
    let day = today;
    for (let left = count; left > 0; left -= isTradingDay(day) ? 1 : 0) {
      day = shiftDay(day, -1);
    }
    return day;
  };
  const signalOn = (signalDate: string) => ({ signalDate, exitDate: addTradingDays(signalDate, HOLD_DAYS) });
  const base = {
    ...WAITING,
    rulesVersion: RULES_VERSION,
    recordedLate: false,
    earningsKnown: true,
    nextEarnings: null,
    holdPct: null,
    option: null,
    checks: [],
    warnings: [],
  } satisfies Partial<StoredTrade>;
  const dueSignal = daysAgo(HOLD_DAYS - 1);
  const endedSignal = daysAgo(3);

  return [
    {
      kind: "due",
      trade: {
        ...base, ...signalOn(dueSignal), id: 1, symbol: "MSFT", displayName: "Microsoft Corporation", setupId: "trend_dip",
        plan: { signalClose: 400, maxEntry: 404, stop: 384, target: 424 },
        status: "open", entryDate: addTradingDays(dueSignal, 1), entry: 401, lastDate: today, lastClose: 409, daysHeld: 9, returnPct: 1.89,
      },
    },
    {
      kind: "ended",
      trade: {
        ...base, ...signalOn(endedSignal), id: 2, symbol: "AMD", displayName: "Advanced Micro Devices, Inc.", setupId: "big_gap_up",
        plan: { signalClose: 150, maxEntry: 153, stop: 138, target: 168 },
        status: "finished", reason: "target", entryDate: addTradingDays(endedSignal, 1), entry: 151, lastDate: today, lastClose: 167,
        daysHeld: 3, exitPrice: 168, closedOn: today, returnPct: 11.15,
      },
    },
    {
      kind: "new",
      trade: {
        ...base, ...signalOn(today), id: 3, symbol: "AAPL", displayName: "Apple Inc.", setupId: "trend_dip",
        plan: { signalClose: 250, maxEntry: 252.4, stop: 240.4, target: 264.4 },
        warnings: ["expensive_options"],
        option: {
          expiration: shiftDay(today, 45), strike: 250, mid: 9.1, spreadPct: 2, openInterest: 4200, impliedVolatility: 0.31,
          volatilityRatio: 1.4, pricing: "expensive", delta: 54, thetaPerDay: 11, breakeven: 259.1, costPerContract: 910,
          profitAtTarget: 760, lossAtStop: 480,
        },
      },
    },
  ];
}
