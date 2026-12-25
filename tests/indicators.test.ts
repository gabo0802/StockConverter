import { averageSameHourVolume, averageVolume, classifyDrop, cleanMarketCandles, dropFormingDailyCandle, dropFormingHourlyCandle, isNearLevel, isRegularMarketHour, simpleMovingAverage } from "@/lib/indicators";

describe("indicator helpers", () => {
  it("calculates simple moving averages", () => {
    expect(simpleMovingAverage([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it("computes average volume from the trailing window", () => {
    expect(
      averageVolume([
        { time: "t1", open: 1, high: 1, low: 1, close: 1, volume: 10 },
        { time: "t2", open: 1, high: 1, low: 1, close: 1, volume: 30 },
      ]),
    ).toBe(20);
  });

  it("classifies regular and strong drops", () => {
    expect(classifyDrop(495, 500, 2.5, 5.5).kind).toBe("regular");
    expect(classifyDrop(493.5, 500, 2.5, 5.5).kind).toBe("strong");
    expect(classifyDrop(499, 500, 2.5, 5.5).kind).toBe("none");
  });

  it("checks support proximity with percentage tolerance", () => {
    expect(isNearLevel(100.4, 100, 0.005)).toBe(true);
    expect(isNearLevel(101, 100, 0.005)).toBe(false);
  });

  it("identifies regular market hourly timestamps", () => {
    expect(isRegularMarketHour("2026-05-09T13:30:00.000Z")).toBe(true);
    expect(isRegularMarketHour("2026-05-09T22:00:00.000Z")).toBe(false);
  });

  it("removes extended-hours and suspicious candles", () => {
    const result = cleanMarketCandles(
      [
        { time: "2026-05-09T13:30:00.000Z", open: 100, high: 101, low: 99.8, close: 100.5, volume: 10 },
        { time: "2026-05-09T22:00:00.000Z", open: 100.5, high: 101, low: 100.2, close: 100.7, volume: 10 },
        { time: "2026-05-09T14:30:00.000Z", open: 100.7, high: 160, low: 70, close: 101, volume: 10 },
      ],
      { regularHoursOnly: true, rangeThresholdPct: 0.18 },
    );

    expect(result.candles).toHaveLength(1);
    expect(result.removedExtendedHours).toBe(1);
    expect(result.removedSuspicious).toBe(1);
  });

  it("keeps real earnings gaps but drops a jump the next candle undoes", () => {
    const flat = (time: string, price: number) => ({ time, open: price, high: price * 1.01, low: price * 0.99, close: price, volume: 10 });
    const gap = [flat("t1", 100), flat("t2", 137), flat("t3", 138)];
    const spike = [flat("t1", 100), flat("t2", 137), flat("t3", 100.5)];

    expect(cleanMarketCandles(gap).candles).toHaveLength(3);
    expect(cleanMarketCandles(spike).candles.map((candle) => candle.time)).toEqual(["t1", "t3"]);
  });

  it("compares volume with the same hour on earlier days only", () => {
    const bar = (time: string, volume: number) => ({ time, open: 1, high: 1, low: 1, close: 1, volume });
    const candles = [
      bar("2026-05-11T13:30:00.000Z", 100),
      bar("2026-05-11T16:30:00.000Z", 10),
      bar("2026-05-12T13:30:00.000Z", 300),
      bar("2026-05-12T16:30:00.000Z", 50),
    ];
    expect(averageSameHourVolume(candles, candles[3])).toBe(10);
    expect(averageSameHourVolume(candles, candles[2])).toBe(100);
  });

  it("drops today's daily candle until the 4 PM close", () => {
    const candles = [{ time: "2026-05-12T13:30:00.000Z", open: 1, high: 1, low: 1, close: 1, volume: 1 }];
    expect(dropFormingDailyCandle(candles, Date.parse("2026-05-12T19:59:00.000Z"))).toHaveLength(0);
    expect(dropFormingDailyCandle(candles, Date.parse("2026-05-12T20:00:00.000Z"))).toHaveLength(1);
    expect(dropFormingDailyCandle(candles, Date.parse("2026-05-13T15:00:00.000Z"))).toHaveLength(1);
  });

  describe("dropFormingHourlyCandle", () => {
    const bar = (time: string) => ({ time, open: 1, high: 1, low: 1, close: 1, volume: 1 });
    // May 2026 is EDT (UTC-4): 14:30Z is the 10:30 AM bar, 19:30Z is the 3:30 PM bar.
    const candles = [bar("2026-05-12T13:30:00.000Z"), bar("2026-05-12T14:30:00.000Z")];

    it("drops the latest bar while it is still forming", () => {
      const result = dropFormingHourlyCandle(candles, Date.parse("2026-05-12T15:10:00.000Z"));
      expect(result.droppedForming).toBe(true);
      expect(result.candles).toHaveLength(1);
    });

    it("keeps the latest bar once its hour has ended", () => {
      const result = dropFormingHourlyCandle(candles, Date.parse("2026-05-12T15:30:00.000Z"));
      expect(result.droppedForming).toBe(false);
      expect(result.candles).toHaveLength(2);
    });

    it("treats the 3:30 PM bar as closed at the 4:00 PM bell", () => {
      const lastBar = [bar("2026-05-12T19:30:00.000Z")];
      expect(dropFormingHourlyCandle(lastBar, Date.parse("2026-05-12T19:45:00.000Z")).droppedForming).toBe(true);
      expect(dropFormingHourlyCandle(lastBar, Date.parse("2026-05-12T20:00:00.000Z")).droppedForming).toBe(false);
    });
  });
});
