import { describeProgress } from "@/lib/option-study/status";
import { buildTrades, compareGroup, type StudyDay, type StudyQuote, type StudyTrade } from "@/lib/option-study/study";
import { addTradingDays } from "@/lib/swing/calendar";
import { callPrice, daysUntil } from "@/lib/swing/options";

/** Repeatable normal random numbers. */
function randomNormal(seed: number): () => number {
  let state = seed;
  const uniform = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

function tradingDays(from: string, count: number): string[] {
  const days = [from];
  while (days.length < count) {
    days.push(addTradingDays(days[days.length - 1], 1));
  }
  return days;
}

/**
 * Sixteen stocks, half with options labelled cheap. Options are priced with 30% volatility;
 * `cheapMoves` is how much the cheap half really moves, so 0.3 means they are fairly priced.
 */
function madeUpMarket(options: { cheapMoves: number; cheapClimbPerDay: number; seed: number }) {
  const normal = randomNormal(options.seed);
  const dates = tradingDays("2027-01-04", 160);
  const days: StudyDay[] = [];
  const quotes: StudyQuote[] = [];
  let contractId = 0;
  for (let stock = 0; stock < 16; stock += 1) {
    const isCheap = stock % 2 === 0;
    const symbol = `S${stock}`;
    const daily = (isCheap ? options.cheapMoves : 0.3) / Math.sqrt(252);
    let price = 100;
    const prices = dates.map((_, index) => {
      if (index > 0) {
        price *= Math.exp(daily * normal() - (daily * daily) / 2 + (isCheap ? options.cheapClimbPerDay : 0));
      }
      return price;
    });
    dates.forEach((day, index) => {
      days.push({
        symbol,
        day,
        price: prices[index],
        previousClose: prices[Math.max(0, index - 1)],
        yearVolatility: isCheap ? 0.4 : 0.3,
      });
      // A fresh at-the-money call each day, quoted that day and on its selling day.
      const expiration = new Date(Date.parse(day) + 45 * 86_400_000).toISOString().slice(0, 10);
      contractId += 1;
      for (const at of [index, index + 10]) {
        if (at < dates.length) {
          const left = daysUntil(new Date(`${expiration}T00:00:00Z`), Date.parse(`${dates[at]}T16:30:00Z`));
          const value = callPrice(prices[at], prices[index], left, 0.3);
          quotes.push({
            symbol,
            day: dates[at],
            contractId,
            expiration,
            strike: prices[index],
            price: prices[at],
            bid: value * 0.99,
            ask: value * 1.01,
          });
        }
      }
    });
  }
  return buildTrades(days, quotes).trades;
}

function averageOf(trades: StudyTrade[], label: string, key: "returnPct" | "optionPct") {
  const group = trades.filter((trade) => trade.label === label);
  return group.reduce((sum, trade) => sum + trade[key], 0) / group.length;
}

describe("option study on made-up markets", () => {
  it("finds no effect when cheap stocks climb but their options are fairly priced", () => {
    const trades = madeUpMarket({ cheapMoves: 0.3, cheapClimbPerDay: 0.003, seed: 7 });
    // The trap: the plain return makes cheap options look far better.
    expect(averageOf(trades, "cheap", "returnPct") - averageOf(trades, "normal", "returnPct")).toBeGreaterThan(20);
    const result = compareGroup(trades, "cheap");
    expect(Math.abs(result.difference)).toBeLessThan(3);
    expect(result.verdict).toBe("no_useful_difference");
  });

  it("finds a real effect when cheap options are priced below how much the stock moves", () => {
    const result = compareGroup(madeUpMarket({ cheapMoves: 0.42, cheapClimbPerDay: 0, seed: 7 }), "cheap");
    expect(result.verdict).toBe("helps");
    expect(result.difference).toBeGreaterThan(8);
  });

  it("finds harm when cheap options are still overpriced", () => {
    expect(compareGroup(madeUpMarket({ cheapMoves: 0.18, cheapClimbPerDay: 0, seed: 7 }), "cheap").verdict).toBe("hurts");
  });
});

describe("compareGroup", () => {
  const trades = (dayCount: number, cheapPct: (stock: number) => number): StudyTrade[] =>
    tradingDays("2027-01-04", dayCount).flatMap((day, index) =>
      Array.from({ length: 20 }, (_, stock) => ({
        symbol: `S${stock}`,
        day,
        label: stock < 10 ? ("cheap" as const) : ("normal" as const),
        returnPct: 0,
        stockPct: 0,
        optionPct: (stock < 10 ? cheapPct(stock) : 0) + (((index * 7 + stock * 3) % 11) - 5),
      })),
    );

  it("says too early before 13 two-week periods, however good it looks", () => {
    expect(compareGroup(trades(100, () => 50), "cheap").verdict).toBe("too_early");
    expect(compareGroup(trades(135, () => 50), "cheap").verdict).toBe("helps");
  });

  it("does not call it proven when one stock carries the result", () => {
    const result = compareGroup(trades(135, (stock) => (stock === 0 ? 100 : 0)), "cheap");
    expect(result.low).toBeGreaterThan(0);
    expect(result.verdict).toBe("leans_better");
  });

  it("ignores days with nothing to compare against", () => {
    const onlyCheap = trades(135, () => 50).filter((trade) => trade.label === "cheap");
    expect(compareGroup(onlyCheap, "cheap")).toMatchObject({ verdict: "too_early", periods: 0 });
  });
});

describe("buildTrades", () => {
  const dates = tradingDays("2027-01-04", 14);
  const buyDay = dates[1];
  const market = (change: {
    exit?: Array<Partial<StudyQuote> | null>;
    days?: (day: StudyDay) => StudyDay | null;
    lastDay?: number;
    ask?: number;
  }) => {
    const count = change.lastDay ?? 14;
    const days = dates.slice(0, count).flatMap((day) => {
      const base = { symbol: "AAPL", day, price: 100, previousClose: 100, yearVolatility: 0.5 };
      return (change.days ? change.days(base) : base) ?? [];
    });
    const quote = (day: string): StudyQuote => ({
      symbol: "AAPL",
      day,
      contractId: 1,
      expiration: "2027-02-19",
      strike: 100,
      price: 100,
      bid: 4,
      ask: change.ask ?? 4.2,
    });
    const quotes = [quote(dates[0]), quote(buyDay)];
    (change.exit ?? [{}]).forEach((exit, extra) => {
      if (exit && 11 + extra < count) {
        quotes.push({ ...quote(dates[11 + extra]), ...exit });
      }
    });
    return buildTrades(days, quotes);
  };

  it("labels from the day before, buys at the ask and sells at the bid ten trading days later", () => {
    const { trades } = market({ exit: [{ bid: 6.3, ask: 6.5, price: 105 }] });
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({ day: buyDay, label: "cheap" });
    expect(trades[0].returnPct).toBeCloseTo(50);
    expect(trades[0].stockPct).toBeCloseTo(5);
    // About 0.55 shares' worth of the $5 rise is removed from the $2.10 gain.
    expect(trades[0].optionPct).toBeGreaterThan(-20);
    expect(trades[0].optionPct).toBeLessThan(-10);
  });

  it("uses the next two days when the selling day has no quote, then gives up openly", () => {
    expect(market({ exit: [null, { bid: 5 }] }).trades).toHaveLength(1);
    expect(market({ exit: [] })).toMatchObject({ trades: [], noExitQuote: 1, running: 0 });
    expect(market({ exit: [], lastDay: 12 })).toMatchObject({ trades: [], noExitQuote: 0, running: 1 });
  });

  it("counts a call nobody will buy as a total loss", () => {
    const { trades } = market({ exit: [{ bid: null }, { bid: null }, { bid: null, ask: 0.05 }] });
    expect(trades[0].returnPct).toBe(-100);
  });

  it("leaves out wide spreads, stock splits and purchases without a label from the day before", () => {
    expect(market({ ask: 5 })).toMatchObject({ trades: [], wideSpread: 1 });
    expect(market({ days: (day) => (day.day === dates[5] ? { ...day, previousClose: 50 } : day) })).toMatchObject({
      trades: [],
      split: 1,
    });
    expect(market({ days: (day) => (day.day === dates[0] ? null : day) }).trades).toHaveLength(0);
  });
});

describe("describeProgress", () => {
  const days = tradingDays("2027-01-04", 200);

  it("estimates the first answer about six months after the start and moves it when days are missed", () => {
    const start = describeProgress(days.slice(0, 1), [], days[0]);
    const later = describeProgress(days.slice(0, 60), [], days[59]);
    expect(start).toMatchObject({ state: "recording", daysRecorded: 1, missedDays: 0, stalled: false, ready: false });
    expect(start).toHaveProperty("readyOn", expect.stringMatching(/^2027-07/));
    expect(later).toHaveProperty("readyOn", start.state === "recording" ? start.readyOn : "");
  });

  it("reports missed days, a stopped recorder and when there is enough", () => {
    const gap = describeProgress([...days.slice(0, 3), ...days.slice(5, 8)], ["TNA"], days[12]);
    expect(gap).toMatchObject({ daysRecorded: 6, missedDays: 2, stalled: true, incompleteSymbols: ["TNA"] });
    expect(describeProgress(days.slice(0, 150), [], days[149])).toMatchObject({ ready: true });
    expect(describeProgress([], [], days[0])).toEqual({ state: "waiting" });
  });
});
