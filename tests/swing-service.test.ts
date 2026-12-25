import { beforeEach, vi } from "vitest";
import { buildSwingBoard } from "@/lib/swing/service";
import type { PriceCandle } from "@/lib/types";
import { fetchCalls, fetchDailyCandles, fetchOptionExpirations, fetchQuoteSnapshots } from "@/lib/yahoo";

vi.mock("@/lib/yahoo", () => ({
  fetchCalls: vi.fn(),
  fetchDailyCandles: vi.fn(),
  fetchOptionExpirations: vi.fn(),
  fetchQuoteSnapshots: vi.fn(),
}));

const DAY_MS = 24 * 60 * 60 * 1000;
const LAST = Date.UTC(2026, 11, 24, 14, 30);

function history(extraDays: number): PriceCandle[] {
  const total = 260 + extraDays;
  return Array.from({ length: total }, (_, index) => {
    const isGap = index === 259;
    const price = index < 259 ? 100 : 108;
    return {
      time: new Date(LAST - (total - 1 - index) * DAY_MS).toISOString(),
      open: isGap ? 106 : price,
      high: price + 1,
      low: (isGap ? 106 : price) - 1,
      close: price,
      volume: isGap ? 5000 : 1000,
    };
  });
}

describe("buildSwingBoard", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(fetchQuoteSnapshots).mockResolvedValue([
      { symbol: "AAPL", longName: "Apple Inc.", nextEarnings: new Date("2027-01-05T21:00:00Z") },
    ] as Awaited<ReturnType<typeof fetchQuoteSnapshots>>);
    vi.mocked(fetchOptionExpirations).mockRejectedValue(new Error("options down"));
    vi.mocked(fetchCalls).mockResolvedValue([]);
  });

  it("builds a card, flags earnings, and survives failing symbols and options", async () => {
    vi.mocked(fetchDailyCandles).mockImplementation(async (symbol) => {
      if (symbol === "AAPL") {
        return history(0);
      }
      throw new Error("Yahoo is down");
    });
    const board = await buildSwingBoard(Date.UTC(2026, 11, 25));

    expect(board.asOf).toBe("2026-12-24");
    expect(board.symbolsScanned).toBe(1);
    expect(board.failedSymbols).toHaveLength(22);
    expect(board.cards).toHaveLength(1);
    expect(board.cards[0]).toMatchObject({
      symbol: "AAPL",
      setupId: "big_gap_up",
      exitDate: "2027-01-11",
      option: null,
      warnings: ["earnings_before_exit", "no_option_quote"],
    });
  });

  it("lists yesterday's setup as a running trade instead of a new one", async () => {
    vi.mocked(fetchDailyCandles).mockImplementation(async (symbol) => (symbol === "AAPL" ? history(2) : []));
    const board = await buildSwingBoard(Date.UTC(2026, 11, 25));
    expect(board.cards).toHaveLength(0);
    expect(board.openTrades).toMatchObject([{ symbol: "AAPL", dayNumber: 2, entry: 108 }]);
  });
});
