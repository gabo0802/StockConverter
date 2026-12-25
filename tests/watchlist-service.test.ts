import { vi } from "vitest";
import { getWatchlistScreen } from "@/lib/watchlist-service";

const rule = (passed: boolean) => ({ label: "Rule", passed, detail: "" });
const strategy = (strategyId: string, score: number, passed: number, failed: number) => ({
  strategyId,
  strategyName: strategyId,
  direction: "call",
  matched: failed === 0,
  score,
  summary: "",
  reasonsPassed: Array.from({ length: passed }, () => rule(true)),
  reasonsFailed: Array.from({ length: failed }, () => rule(false)),
  warnings: [],
  annotations: [],
});

vi.mock("@/lib/yahoo", () => ({
  fetchQuoteSnapshots: async () => [{ symbol: "SPY", regularMarketPrice: 500 }],
  getCachedSymbolAnalysis: async (symbol: string) => ({
    source: "fresh",
    analysis: { symbol, asOf: "", warnings: [], strategies: [strategy("pm40_hour", 0.4, 2, 3), strategy("bear_channel", 0.75, 3, 1)] },
  }),
}));

describe("getWatchlistScreen", () => {
  it("counts the closest strategy's rules, including the time rules the score leaves out", async () => {
    const { quotes, topOpportunities } = await getWatchlistScreen();
    const expected = { bestStrategyId: "bear_channel", score: 0.75, rulesMet: 3, rulesTotal: 4 };
    expect(quotes.find((row) => row.symbol === "SPY")).toMatchObject(expected);
    expect(topOpportunities[0]).toMatchObject(expected);
  });
});
