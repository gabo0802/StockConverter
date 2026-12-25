import { addTradingDays, isTradingDay } from "@/lib/swing/calendar";
import { summarize, type Outcome } from "@/lib/swing/backtest";
import { buildOptionIdea, callDelta, callPrice, impliedVolatility, pickExpiration } from "@/lib/swing/options";
import { buildDailySeries, checkSetup, planTrade, simulateSetup } from "@/lib/swing/setups";
import type { PriceCandle } from "@/lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;

function day(index: number, close: number, overrides: Partial<PriceCandle> = {}): PriceCandle {
  return {
    time: new Date(Date.UTC(2024, 0, 1, 14, 30) + index * DAY_MS).toISOString(),
    open: close,
    high: close + 1,
    low: close - 1,
    close,
    volume: 1000,
    ...overrides,
  };
}

/** 220 calm days, then a 6-point gap on five times the usual volume. The daily range is 2 points. */
function gapHistory(after: PriceCandle[] = []): PriceCandle[] {
  const calm = Array.from({ length: 220 }, (_, index) => day(index, 100));
  return [...calm, day(220, 108, { open: 106, high: 108.5, low: 105.5, volume: 5000 }), ...after];
}

describe("swing setups", () => {
  it("triggers a gap only when size, follow-through and volume all agree", () => {
    const passes = (last: Partial<PriceCandle>) => {
      const candles = gapHistory();
      candles[220] = { ...candles[220], ...last };
      return checkSetup("big_gap_up", buildDailySeries(candles), 220)?.every((check) => check.passed);
    };
    expect(passes({})).toBe(true);
    expect(passes({ volume: 1500 })).toBe(false);
    expect(passes({ open: 102 })).toBe(false);
    expect(passes({ close: 105.6 })).toBe(false);
  });

  it("triggers a dip in an uptrend but not in a downtrend", () => {
    const trend = (slope: number) => {
      const candles = Array.from({ length: 220 }, (_, index) => day(index, 200 + slope * index));
      const last = candles[219].close;
      return buildDailySeries([...candles, day(220, last - 3), day(221, last - 7)]);
    };
    expect(checkSetup("trend_dip", trend(0.5), 221)?.every((check) => check.passed)).toBe(true);
    expect(checkSetup("trend_dip", trend(-0.5), 221)?.every((check) => check.passed)).toBe(false);
  });

  it("returns nothing without enough history", () => {
    expect(checkSetup("trend_dip", buildDailySeries([day(0, 100), day(1, 101)]), 1)).toBeNull();
  });

  describe("following the plan", () => {
    const plan = planTrade(buildDailySeries(gapHistory()), 220)!;
    const trade = (after: PriceCandle[]) => simulateSetup("big_gap_up", buildDailySeries(gapHistory(after)))[0];

    it("sells at the stop, or at the open when the price gaps below it", () => {
      expect(trade([day(221, 108, { low: plan.stop - 1 })]).exit).toMatchObject({ reason: "stop", price: plan.stop });
      const crash = plan.stop - 5;
      expect(trade([day(221, 108), day(222, crash)]).exit).toMatchObject({ reason: "stop", price: crash });
    });

    it("assumes the stop came first when one day touches both levels", () => {
      const wild = day(221, 108, { low: plan.stop - 1, high: plan.target + 1 });
      expect(trade([wild]).exit?.reason).toBe("stop");
    });

    it("sells at the target, otherwise at the close of day 10", () => {
      expect(trade([day(221, 108, { high: plan.target + 1 })]).exit).toMatchObject({ reason: "target", price: plan.target });
      const quiet = Array.from({ length: 12 }, (_, index) => day(221 + index, 108));
      expect(trade(quiet).exit).toMatchObject({ reason: "time", index: 230 });
    });

    it("skips an open above the buy limit and leaves unfinished trades open", () => {
      expect(trade([day(221, plan.maxEntry + 1)])).toBeUndefined();
      expect(trade([day(221, 108), day(222, 108)]).exit).toBeNull();
    });
  });
});

describe("trading calendar", () => {
  it("knows weekends and NYSE holidays", () => {
    for (const closed of ["2026-12-25", "2027-01-01", "2026-04-03", "2026-11-26", "2026-07-03", "2026-12-26", "2027-06-18"]) {
      expect(isTradingDay(closed), closed).toBe(false);
    }
    // New Year's Day 2028 is a Saturday, and the NYSE stays open the Friday before.
    for (const open of ["2026-12-24", "2027-12-31", "2026-10-12"]) {
      expect(isTradingDay(open), open).toBe(true);
    }
  });

  it("counts 10 sessions across the holidays", () => {
    expect(addTradingDays("2026-12-24", 10)).toBe("2027-01-11");
  });
});

describe("option ideas", () => {
  const now = Date.parse("2026-12-25T00:00:00Z");
  const inDays = (days: number) => new Date(now + days * DAY_MS);
  const plan = { signalClose: 100, maxEntry: 101, stop: 96, target: 106 };
  const quoteAt = (volatility: number) => {
    const fair = callPrice(100, 100, 45, volatility);
    return { strike: 100, bid: fair - 0.05, ask: fair + 0.05, openInterest: 5000 };
  };
  const idea = (volatility: number, call = quoteAt(volatility)) =>
    buildOptionIdea({ calls: [call], expiration: inDays(45), price: 100, plan, usualVolatility: 0.3, now });

  it("matches a textbook Black-Scholes price and recovers its volatility", () => {
    // S=100, K=100, r=4%, sigma=20%, one year.
    expect(callPrice(100, 100, 365, 0.2)).toBeCloseTo(9.925, 2);
    expect(impliedVolatility(callPrice(100, 105, 45, 0.37), 100, 105, 45)).toBeCloseTo(0.37, 4);
    expect(callDelta(100, 100, 365, 0.2)).toBeCloseTo(0.618, 2);
  });

  it("picks the expiration closest to 45 days and ignores ones outside 30 to 75", () => {
    expect(pickExpiration([inDays(3), inDays(35), inDays(56), inDays(200)], now)).toEqual(inDays(35));
    expect(pickExpiration([inDays(3), inDays(200)], now)).toBeNull();
  });

  it("reports delta, theta and whether the option is cheap", () => {
    const { option } = idea(0.3)!;
    expect(option.delta).toBeGreaterThan(50);
    expect(option.delta).toBeLessThan(60);
    expect(option.thetaPerDay).toBeGreaterThan(0);
    expect(option.costPerContract - 45 * option.thetaPerDay).toBeGreaterThan(-option.costPerContract);
    expect(option.pricing).toBe("normal");
    expect(idea(0.2)!.option.pricing).toBe("cheap");
    expect(idea(0.5)!.option.pricing).toBe("expensive");
    expect(idea(0.5)!.warnings).toContain("expensive_options");
    expect(option.profitAtTarget).toBeGreaterThan(0);
    expect(option.lossAtStop).toBeLessThan(0);
  });

  it("warns about hard-to-trade contracts and refuses ones without a quote", () => {
    const thin = { ...quoteAt(0.3), bid: 3.5, ask: 5, openInterest: 3 };
    expect(idea(0.3, thin)!.warnings).toEqual(expect.arrayContaining(["wide_spread", "thin_options"]));
    expect(idea(0.3, { ...quoteAt(0.3), bid: 0 })).toBeNull();
  });
});

describe("track record verdicts", () => {
  const outcomes = (edges: number[]): Outcome[] =>
    edges.map((edgePct, index) => ({
      symbol: "SPY",
      date: new Date(Date.UTC(2020, 0, 1) + index * 14 * DAY_MS).toISOString().slice(0, 10),
      returnPct: edgePct,
      edgePct,
    }));
  const noisy = (average: number) => Array.from({ length: 100 }, (_, index) => average + (index % 2 ? 5 : -5));

  it("needs strong proof before claiming an edge", () => {
    expect(summarize(outcomes(noisy(0)))?.verdict).toBe("unproven");
    expect(summarize(outcomes(noisy(1.2)))?.verdict).toBe("promising");
    expect(summarize(outcomes(noisy(2)))?.verdict).toBe("edge");
    expect(summarize(outcomes(noisy(-2)))?.verdict).toBe("loses");
    expect(summarize(outcomes([5, 5, 5]))?.verdict).toBe("too_few");
    expect(summarize([])).toBeNull();
  });
});
