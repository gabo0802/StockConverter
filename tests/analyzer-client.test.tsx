// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AnalyzerClient } from "@/components/analyzer-client";
import type { AnalysisResponse, WatchlistResponse } from "@/lib/types";
import type { SwingBoardResponse } from "@/lib/swing/types";
import { beforeEach, vi } from "vitest";

vi.mock("@/components/strategy-chart", () => ({
  StrategyChart: () => <div>chart</div>,
}));

const swingResponse: SwingBoardResponse = {
  asOf: "2026-12-24",
  symbolsScanned: 23,
  failedSymbols: [],
  cards: [],
  openTrades: [],
  generatedAt: "2026-12-25T00:00:00.000Z",
};

const mockResponse: AnalysisResponse = {
  symbol: "SPY",
  asOf: "2026-05-09T16:00:00.000Z",
  matchedStrategy: {
    strategyId: "pm40_hour",
    strategyName: "PM 40 en Hora",
    direction: "call",
    matched: true,
    score: 1,
    summary: "Matched.",
    reasonsPassed: [{ label: "A", passed: true, detail: "ok" }],
    reasonsFailed: [],
    warnings: [],
    annotations: [],
  },
  summary: "PM 40 en Hora: Matched.",
  indicators: {
    currentPrice: 501.25,
    latestClose: 500,
    latestVolume: 100,
    averageHourlyVolume: 90,
    ma20: 499,
    ma40: 498,
    ma100: 495,
    ma200: 490,
    dailyMa100: 495,
    dailyMa200: 490,
    dailySupport: 495,
    sessionFirstCandleLow: 497,
  },
  signals: [{ label: "A", passed: true, detail: "ok" }],
  warnings: [],
  annotations: [],
  candles: { hourly: [], daily: [] },
  strategies: [
    {
      strategyId: "pm40_hour",
      strategyName: "PM 40 en Hora",
      direction: "call",
      matched: true,
      score: 1,
      summary: "Matched.",
      reasonsPassed: [{ label: "A", passed: true, detail: "ok" }],
      reasonsFailed: [],
      warnings: [],
      annotations: [],
    },
    {
      strategyId: "bear_channel",
      strategyName: "Canal Bajista",
      direction: "call",
      matched: false,
      score: 0.5,
      summary: "The bearish channel setup is incomplete or still trading inside the channel.",
      reasonsPassed: [],
      reasonsFailed: [{ label: "Descending channel exists", passed: false, detail: "No clear descending channel was detected." }],
      warnings: [],
      annotations: [],
    },
  ],
  disclaimer: "Educational only",
};

const watchlistResponse: WatchlistResponse = {
  watchlist: ["SPY", "QQQ", "AAPL", "MSFT", "META", "AMZN", "NFLX", "TSLA", "NVDA", "GOOGL", "WMT", "AMD", "INTC", "MU", "TNA", "BAC", "MRNA", "GLD", "SLV", "USO", "XOM", "CVX", "PYPL"],
  quotes: [
    {
      symbol: "SPY",
      displayName: "SPDR S&P 500 ETF Trust",
      regularMarketPrice: 500,
      regularMarketChangePercent: 1.25,
      regularMarketVolume: 1000000,
      marketState: "REGULAR",
      prefilterScore: 42,
      cacheStatus: "fresh",
      analysisStatus: "fresh",
      bestStrategyId: "pm40_hour",
      bestStrategyName: "PM 40 en Hora",
      bestStrategyDirection: "call",
      score: 0.94,
      rulesMet: 4,
      rulesTotal: 4,
      matched: true,
      summary: "Matched.",
      warnings: [],
    },
    {
      symbol: "QQQ",
      displayName: "Invesco QQQ Trust",
      regularMarketPrice: 450,
      regularMarketChangePercent: 0.85,
      regularMarketVolume: 900000,
      marketState: "REGULAR",
      prefilterScore: 40,
      cacheStatus: "cached",
      analysisStatus: "cached",
      bestStrategyId: "bear_channel",
      bestStrategyName: "Canal Bajista",
      bestStrategyDirection: "call",
      score: 0.72,
      rulesMet: 3,
      rulesTotal: 4,
      matched: false,
      summary: "The bearish channel setup is incomplete or still trading inside the channel.",
      warnings: [],
    },
  ],
  shortlisted: ["SPY", "QQQ"],
  topOpportunities: [
    {
      symbol: "SPY",
      bestStrategyId: "pm40_hour",
      bestStrategyName: "PM 40 en Hora",
      bestStrategyDirection: "call",
      score: 0.94,
      matched: true,
      summary: "Matched.",
      warnings: [],
      asOf: "2026-05-09T16:00:00.000Z",
      analysisSource: "fresh",
    },
    {
      symbol: "QQQ",
      bestStrategyId: "bear_channel",
      bestStrategyName: "Canal Bajista",
      bestStrategyDirection: "call",
      score: 0.72,
      matched: false,
      summary: "The bearish channel setup is incomplete or still trading inside the channel.",
      warnings: [],
      asOf: "2026-05-09T16:00:00.000Z",
      analysisSource: "cached",
    },
  ],
  generatedAt: "2026-05-09T16:00:00.000Z",
  ttlSeconds: 120,
};

function installFetchMock(options?: {
  analyzeOk?: boolean;
  analyzeError?: string;
  analysis?: AnalysisResponse;
  swing?: SwingBoardResponse;
}) {
  vi.spyOn(global, "fetch").mockImplementation(async (input) => {
    const url = typeof input === "string" ? input : input instanceof Request ? input.url : String(input);
    if (url.includes("/api/swing")) {
      return { ok: true, json: async () => options?.swing ?? swingResponse } as Response;
    }
    if (url.includes("/api/option-study")) {
      return { ok: true, json: async () => ({ state: "waiting" }) } as Response;
    }
    if (url.includes("/api/watchlist")) {
      return {
        ok: true,
        json: async () => watchlistResponse,
      } as Response;
    }
    if (url.includes("/api/analyze")) {
      if (options?.analyzeOk === false) {
        return {
          ok: false,
          json: async () => ({ error: options.analyzeError ?? "Invalid ticker" }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => options?.analysis ?? mockResponse,
      } as Response;
    }
    throw new Error(`Unhandled fetch URL: ${url}`);
  });
}

async function openPage(hash = "", options?: Parameters<typeof installFetchMock>[0]) {
  installFetchMock(options);
  window.location.hash = hash;
  render(<AnalyzerClient />);
  await waitFor(() => expect(screen.queryByText(/^Checking/)).not.toBeInTheDocument());
}

function search(ticker: string) {
  fireEvent.change(screen.getByLabelText("Ticker"), { target: { value: ticker } });
  fireEvent.submit(screen.getByRole("button", { name: "Analyze" }).closest("form") as HTMLFormElement);
}

describe("AnalyzerClient", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.setItem("strategy-signal-language", "en");
    window.localStorage.setItem("strategy-signal-theme", "light");
  });

  it("answers the day's question first and links to the other pages", async () => {
    await openPage();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Nothing new to buy, and no trades running.");
    expect(screen.getByRole("link", { name: "Calendar" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /SPY.*4 of 4 rules.*No proven edge/ })).toHaveAttribute("href", "#hourly/SPY");
    expect(screen.getByText("Promising, not proven")).toBeInTheDocument();
    expect(screen.getByText(/not financial advice/)).toBeInTheDocument();
  });

  it("opens any ticker from the search box", async () => {
    await openPage("hourly");
    search("spy");
    await waitFor(() => expect(window.location.hash).toBe("#hourly/SPY"));
    expect(await screen.findByRole("heading", { name: /Pullback to the 40-hour average/ })).toBeInTheDocument();
    expect(screen.getByText("chart")).toBeInTheDocument();
  });

  it("lets the user inspect a different strategy and translate the UI", async () => {
    await openPage("hourly/SPY");
    fireEvent.click(await screen.findByRole("button", { name: /Falling channel breakout.*0 of 1 rules/ }));
    expect(screen.getByText("No clear descending channel was detected.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Español" }));
    expect(screen.getByText("Lista de reglas")).toBeInTheDocument();
    expect(screen.getByText("No se detectó un canal bajista claro.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Historial" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("es");
    expect(window.localStorage.getItem("strategy-signal-language")).toBe("es");
  });

  it("toggles dark mode and updates the document theme", async () => {
    await openPage();
    fireEvent.click(screen.getByRole("button", { name: "Dark mode" }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
    expect(window.localStorage.getItem("strategy-signal-theme")).toBe("dark");
    expect(screen.getByRole("button", { name: "Light mode" })).toBeInTheDocument();
  });

  it("renders fetch errors with a way to retry", async () => {
    await openPage("hourly/NOPE", { analyzeOk: false, analyzeError: "Invalid ticker" });
    expect(await screen.findByText("Invalid ticker")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Could not check NOPE." })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("splits the watchlist by full matches and shows rules met, not a percent", async () => {
    await openPage("hourly");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("1 of 2 stocks meets every hourly rule.");
    const met = screen.getByRole("heading", { name: "Every rule met" }).closest("section") as HTMLElement;
    expect(within(met).getByRole("link")).toHaveTextContent(/SPY.*\$500\.00.*4 of 4 rules.*No proven edge/);
    const rest = screen.getByRole("heading", { name: "Not every rule met" }).closest("section") as HTMLElement;
    expect(within(rest).getByRole("link")).toHaveTextContent(/QQQ.*3 of 4 rules.*No proven edge/);
    expect(screen.queryByText(/72%|94%/)).not.toBeInTheDocument();
  });

  it("opens on the closest strategy and explains the live price next to the rules' price", async () => {
    const analysis: AnalysisResponse = {
      ...mockResponse,
      matchedStrategy: null,
      strategies: mockResponse.strategies.map((strategy) => ({
        ...strategy,
        matched: false,
        score: strategy.strategyId === "bear_channel" ? 0.67 : 0.33,
      })),
    };
    await openPage("hourly/SPY", { analysis });
    expect(await screen.findByRole("heading", { name: /Falling channel breakout/ })).toBeInTheDocument();
    expect(screen.getByText(/The rules used the candle that closed/)).toHaveTextContent(/\$500\.00.*\$501\.25/);
    expect(screen.getByText(/past signals\. 10 trading days later/)).toBeInTheDocument();
  });

  it("shows every setup's record on its own page and survives a broken link", async () => {
    await openPage("records");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("No setup has proven it beats just holding the stock.");
    expect(screen.getAllByText(/^(No proven edge|Too few trades to judge)$/)).toHaveLength(8);
    expect(await screen.findByText(/The first prices will be saved on the next market day/)).toBeInTheDocument();
    window.location.hash = "hourly/%E0";
    expect(await screen.findByRole("heading", { name: "Every rule met" })).toBeInTheDocument();
  });
});
