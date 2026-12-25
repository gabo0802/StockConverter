import { calendarDays, expectedClose, readMarketClock, tradingDaysBetween } from "@/lib/market-clock";
import { describeStale, describeStatus, describeToday, listTrades } from "@/lib/swing/today";
import type { OpenSwingTrade, SwingBoardResponse, SwingCard } from "@/lib/swing/types";

const card = (symbol: string, over: Partial<SwingCard> = {}): SwingCard => ({
  symbol,
  displayName: symbol,
  setupId: "trend_dip",
  signalDate: "2026-12-24",
  exitDate: "2027-01-11",
  plan: { signalClose: 100, maxEntry: 101, stop: 96, target: 106 },
  checks: [],
  option: null,
  nextEarnings: null,
  warnings: [],
  ...over,
});
const running = (symbol: string, exitDate: string): OpenSwingTrade => ({
  symbol,
  setupId: "trend_dip",
  entryDate: "2026-12-15",
  exitDate,
  dayNumber: 8,
  entry: 100,
  lastClose: 104,
  returnPct: 4,
  stop: 96,
  target: 106,
});
const board = (over: Partial<SwingBoardResponse> = {}): SwingBoardResponse => ({
  asOf: "2026-12-24",
  symbolsScanned: 23,
  failedSymbols: [],
  cards: [],
  openTrades: [],
  generatedAt: "2026-12-25T00:00:00.000Z",
  ...over,
});
/** New York is five hours behind UTC in winter. */
const at = (time: string) => Date.parse(`${time}:00-05:00`);
const headline = (data: SwingBoardResponse, time: string, locale: "en" | "es" = "en") => {
  const clock = readMarketClock(at(time));
  return describeToday(listTrades(data, clock), clock, locale);
};

describe("market clock", () => {
  it("knows holidays, weekends and the parts of a trading day", () => {
    expect(readMarketClock(at("2026-12-25T12:00"))).toEqual({ today: "2026-12-25", phase: "closed_day", nextCheck: "2026-12-28" });
    expect(readMarketClock(at("2026-12-28T09:29"))).toMatchObject({ phase: "before_open", nextCheck: "2026-12-28" });
    expect(readMarketClock(at("2026-12-28T09:30")).phase).toBe("open");
    expect(readMarketClock(at("2026-12-28T16:00"))).toMatchObject({ phase: "after_close", nextCheck: "2026-12-29" });
  });

  it("uses the New York date late in the evening", () => {
    expect(readMarketClock(Date.parse("2026-12-29T03:00:00Z")).today).toBe("2026-12-28");
  });

  it("expects a close only after the data has had time to arrive", () => {
    expect(expectedClose(at("2026-12-28T17:59"))).toBe("2026-12-24");
    expect(expectedClose(at("2026-12-28T18:00"))).toBe("2026-12-28");
  });

  it("leaves closed days out of the calendar, except the day it is opened", () => {
    expect(tradingDaysBetween("2026-12-24", "2026-12-29")).toBe(2);
    expect(calendarDays("2026-12-24", "2026-12-29", "2026-12-28")).toEqual(["2026-12-24", "2026-12-28", "2026-12-29"]);
    // Opened on a Saturday: that Saturday shows, but not the holiday before it or the Sunday after.
    expect(calendarDays("2026-12-24", "2026-12-29", "2026-12-26")).toEqual(["2026-12-24", "2026-12-26", "2026-12-28", "2026-12-29"]);
  });
});

describe("today's answer", () => {
  it("says when there is nothing to do", () => {
    expect(headline(board(), "2026-12-25T12:00")).toBe("Nothing new to buy, and no trades running.");
    expect(headline(board({ openTrades: [running("WMT", "2026-12-30"), running("AAPL", "2026-12-29")] }), "2026-12-25T12:00")).toBe(
      "Nothing new to buy. Next sale: AAPL by Tuesday.",
    );
  });

  it("names a new trade with its buy and sell days, in both languages", () => {
    const data = board({ cards: [card("WMT")] });
    expect(headline(data, "2026-12-25T12:00")).toBe("One new trade: WMT call, buy Monday, sell by Jan 11.");
    expect(headline(data, "2026-12-25T12:00", "es")).toMatch(/WMT.*lunes/);
    expect(headline(board({ cards: [card("WMT"), card("NVDA")] }), "2026-12-28T08:00")).toBe("2 new trades to buy today.");
  });

  it("stops saying buy once the open has passed", () => {
    const text = headline(board({ cards: [card("WMT")] }), "2026-12-28T09:30");
    expect(text).toBe("WMT call: the buy was at today's open.");
  });

  it("puts a sale due today first, until the close", () => {
    const data = board({ openTrades: [running("AAPL", "2026-12-29")] });
    expect(headline(data, "2026-12-29T10:00")).toBe("Sell AAPL today.");
    expect(headline(data, "2026-12-29T16:30")).not.toContain("today");
  });

  it("keeps a new setup and a running trade in the same stock apart", () => {
    const trades = listTrades(board({ cards: [card("WMT")], openTrades: [running("WMT", "2026-12-30")] }), readMarketClock(at("2026-12-25T12:00")));
    expect(new Set(trades.map((trade) => trade.key)).size).toBe(2);
    expect(trades[0]).toMatchObject({ kind: "new", start: "2026-12-28", end: "2027-01-11" });
  });

  it("says which close it used and warns when a newer one is missing", () => {
    const now = at("2026-12-25T12:00");
    expect(describeStatus(board(), readMarketClock(now), "en")).toBe(
      "23 stocks checked at the Thu, Dec 24 close. Market closed today; next check after the Mon, Dec 28 close.",
    );
    expect(describeStale(board(), now, "en")).toBeNull();
    expect(describeStale(board({ asOf: "2026-12-23" }), now, "en")).toContain("The Thu, Dec 24 close has not arrived yet");
  });
});
