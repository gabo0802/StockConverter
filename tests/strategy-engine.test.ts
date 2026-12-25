import { buildAnalysisResponse, buildMarketContext, evaluateStrategies } from "@/lib/strategy-engine";
import type { PriceCandle } from "@/lib/types";
import { makeContextData, makeSequence } from "@/tests/fixtures";

describe("strategy engine", () => {
  it("matches PM40 hour when hourly structure is bullish and near PM40", () => {
    const { hourly, daily } = makeContextData({ hourly: makeSequence(500, 240, "up") });
    const recentDescendingHighs = [541.5, 540.8, 540.1, 539.2, 538.8, 538.1, 537.7, 537.2, 536.8, 536.4, 536.1, 535.8, 535.4];

    recentDescendingHighs.forEach((high, index) => {
      const candleIndex = hourly.length - 14 + index;
      hourly[candleIndex] = {
        ...hourly[candleIndex],
        open: high - 1.8,
        high,
        low: high - 3.2,
        close: high - 1.2,
        volume: 12_000_000 + index * 100_000,
      };
    });

    hourly[hourly.length - 1] = {
      ...hourly[hourly.length - 1],
      time: new Date(Date.UTC(2026, 4, 9, 16, 0, 0)).toISOString(),
      open: 533.4,
      low: 532.1,
      high: 537.3,
      close: 536.6,
      volume: 18_000_000,
      ma20: 536.9,
      ma40: 532.5,
      ma100: 526.4,
      ma200: 518.2,
    };

    const context = buildMarketContext({
      symbol: "SPY",
      displayName: "SPDR S&P 500 ETF Trust",
      hourly,
      daily,
    });

    const pm40 = evaluateStrategies(context).find((strategy) => strategy.strategyId === "pm40_hour");
    expect(pm40?.matched).toBe(true);
  });

  it("returns no full match when all setups are incomplete", () => {
    const response = buildAnalysisResponse({
      symbol: "SPY",
      displayName: "SPY",
      ...makeContextData({
        hourly: makeSequence(500, 90, "flat"),
        daily: makeSequence(500, 220, "flat"),
      }),
    });

    expect(response.matchedStrategy).toBeNull();
    expect(response.strategies).toHaveLength(7);
  });

  it("tags every strategy with its call or put direction", () => {
    const { hourly, daily } = makeContextData();
    const context = buildMarketContext({ symbol: "SPY", displayName: "SPY", hourly, daily });
    const directions = Object.fromEntries(
      evaluateStrategies(context).map((strategy) => [strategy.strategyId, strategy.direction]),
    );

    expect(directions).toEqual({
      first_gap_up: "call",
      strong_floor: "call",
      regular_or_strong_drop: "call",
      pm40_hour: "call",
      bear_channel: "call",
      put_first_red_10am: "put",
      put_bear_channel: "put",
    });
  });

  it("scales the drop threshold to each ticker's own daily range", () => {
    // Both tickers fall 3 points over the last 8 hours. Only the calm one should call that a drop.
    const hourly = makeSequence(500, 90, "flat").map((candle, index) =>
      index < 89 ? candle : { ...candle, open: 498, high: 498.2, low: 497, close: 497.2 },
    );
    const wide = makeSequence(500, 220, "flat").map((candle) => ({ ...candle, high: candle.high + 10, low: candle.low - 10 }));
    const dropPasses = (daily: PriceCandle[]) =>
      evaluateStrategies(buildMarketContext({ symbol: "BAC", displayName: "BAC", ...makeContextData({ hourly, daily }) }))
        .find((strategy) => strategy.strategyId === "regular_or_strong_drop")
        ?.reasonsPassed.some((reason) => reason.label === "Drop size qualifies");

    expect(dropPasses(makeSequence(500, 220, "flat"))).toBe(true);
    expect(dropPasses(wide)).toBe(false);
  });

  it("gives no credit for rules that do not apply or only check the clock", () => {
    const { hourly, daily } = makeContextData({
      hourly: makeSequence(500, 90, "flat"),
      daily: makeSequence(500, 220, "flat"),
    });
    const drop = evaluateStrategies(buildMarketContext({ symbol: "SPY", displayName: "SPY", hourly, daily })).find(
      (strategy) => strategy.strategyId === "regular_or_strong_drop",
    );

    expect(drop?.reasonsPassed.map((reason) => reason.label)).toEqual(["After 11 AM"]);
    expect(drop?.score).toBe(0);
  });

  it("uses whichever daily average is closest to the price as the floor", () => {
    const { hourly, daily } = makeContextData();
    const last = daily[daily.length - 1];
    const floorWith = (ma100: number, ma200: number) =>
      buildMarketContext({
        symbol: "SPY",
        displayName: "SPY",
        hourly,
        daily: [...daily.slice(0, -1), { ...last, close: 500, ma100, ma200 }],
      }).dailyFloor;

    expect(floorWith(498, 450)).toBe(498);
    expect(floorWith(450, 503)).toBe(503);
  });

  it("keeps judging the 10 AM candle for the rest of the session", () => {
    const { hourly, daily } = makeContextData();
    const base = hourly[hourly.length - 1];
    // May 2026 is EDT: 14:30Z is the 10:30 AM bar.
    const red = { ...base, time: "2026-05-20T14:30:00.000Z", open: 540, high: 540.2, low: 535, close: 535.2 };
    const later = { ...base, time: "2026-05-20T17:30:00.000Z", open: 535, high: 537, low: 534.9, close: 536.8 };
    const put = evaluateStrategies(
      buildMarketContext({ symbol: "SPY", displayName: "SPY", hourly: [...hourly, red, later], daily }),
    ).find((strategy) => strategy.strategyId === "put_first_red_10am");

    expect(put?.reasonsPassed.map((reason) => reason.label)).toContain("10 AM candle is red");
  });

  it("matches bearish channel when the latest candle breaks a recent descending ceiling", () => {
    const { hourly, daily } = makeContextData({ hourly: makeSequence(700, 120, "up") });
    const recentHighs = [
      719.8, 718.1, 716.5, 715.9, 714.7, 713.9, 712.8, 711.6, 710.5, 709.7,
      708.8, 707.9, 706.8, 705.9, 705.1,
    ];

    recentHighs.forEach((high, index) => {
      const candleIndex = hourly.length - 16 + index;
      hourly[candleIndex] = {
        ...hourly[candleIndex],
        open: high - 3.2,
        high,
        low: high - 5.4,
        close: high - 2.2,
        volume: 9_000_000 + index * 120_000,
      };
    });

    hourly[hourly.length - 1] = {
      ...hourly[hourly.length - 1],
      time: new Date(Date.UTC(2026, 4, 12, 16, 0, 0)).toISOString(),
      open: 703.3,
      low: 702.4,
      high: 708.2,
      close: 707.4,
      volume: 12_500_000,
    };

    const context = buildMarketContext({
      symbol: "AMZN",
      displayName: "Amazon.com, Inc.",
      hourly,
      daily,
    });

    const bearChannel = evaluateStrategies(context).find(
      (strategy) => strategy.strategyId === "bear_channel",
    );

    expect(bearChannel?.matched).toBe(true);
  });
});
