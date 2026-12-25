// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, vi } from "vitest";
import { PaperTrades } from "@/components/paper-trades";
import type { LoggedTrade, PaperLogResponse, SetupProgress } from "@/lib/paper-trades/types";

const trade: LoggedTrade = {
  id: 1,
  rulesVersion: "1",
  symbol: "NVDA",
  displayName: "NVIDIA Corporation",
  setupId: "trend_dip",
  signalDate: "2027-01-04",
  exitDate: "2027-01-19",
  plan: { signalClose: 100, maxEntry: 101, stop: 96, target: 106 },
  checks: [{ id: "sharp_dip", passed: true, value: 6.2 }],
  option: null,
  nextEarnings: null,
  warnings: ["no_option_quote"],
  recordedLate: true,
  earningsKnown: false,
  status: "finished",
  reason: "target",
  entryDate: "2027-01-05",
  entry: 100.5,
  lastDate: "2027-01-07",
  lastClose: 105,
  daysHeld: 3,
  exitPrice: 106,
  closedOn: "2027-01-07",
  returnPct: 5.4,
  holdPct: 0.6,
  missingDay: null,
  priceFactor: 1,
  optionQuotes: { signal: null, latest: null, exit: null },
  optionReturnPct: null,
};
const early: SetupProgress = { finished: 1, skipped: 0, result: null };
const log: Extract<PaperLogResponse, { state: "ready" }> = {
  state: "ready",
  rulesVersion: "1",
  startedOn: "2027-01-04",
  lastSession: "2027-01-08",
  sessions: 5,
  needed: { trades: 30, sessions: 40 },
  behind: false,
  incompleteDays: [],
  trades: [trade],
  setups: { trend_dip: early, big_gap_up: { ...early, finished: 0 } },
};

function show(response: PaperLogResponse, locale: "en" | "es" = "en") {
  vi.spyOn(global, "fetch").mockResolvedValue({ ok: true, json: async () => response } as Response);
  render(<PaperTrades locale={locale} />);
}

describe("PaperTrades", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("explains each empty state in both languages", async () => {
    show({ state: "not_set_up" });
    expect(await screen.findByText(/has not started yet/)).toBeInTheDocument();
    show({ ...log, startedOn: null, lastSession: null, trades: [] }, "es");
    expect(await screen.findByText(/Empieza después del próximo cierre/)).toBeInTheDocument();
    show({ ...log, trades: [] });
    expect(await screen.findByText(/No setups have triggered since/)).toBeInTheDocument();
  });

  it("shows a finished trade with its gaps, and refuses to judge early", async () => {
    show(log);
    expect(await screen.findByText("+5.4%")).toBeInTheDocument();
    expect(screen.getByText("+0.6%")).toBeInTheDocument();
    expect(screen.getByText(/Hit the target/)).toHaveTextContent("$106.00, Jan 7");
    expect(screen.getByText(/Recorded late/)).toBeInTheDocument();
    expect(screen.getByText("No usable quote when it triggered")).toBeInTheDocument();
    expect(screen.getAllByText("Too early to judge")).toHaveLength(2);
    expect(screen.getByText(/1 of 30 finished trades and 5 of 40 market days/)).toBeInTheDocument();
    expect(screen.queryByText(/Live log/)).not.toBeInTheDocument();
  });

  it("marks open trades, missed days and results from older rules", async () => {
    show({
      ...log,
      behind: true,
      incompleteDays: [{ date: "2027-01-06", symbols: ["TNA"], wholeDay: false }],
      trades: [
        { ...trade, rulesVersion: "0" },
        { ...trade, id: 2, symbol: "AMD", status: "waiting", reason: null, returnPct: null, entry: null, entryDate: null, recordedLate: false },
      ],
    });
    expect(await screen.findByText("Buys at the next open")).toBeInTheDocument();
    expect(screen.getByText(/Older rules \(version 0\)/)).toBeInTheDocument();
    expect(screen.getByText(/missed at least one market day/)).toBeInTheDocument();
    expect(screen.getByText("Not checked on Wed, Jan 6 because prices were unavailable: TNA.")).toBeInTheDocument();
  });

  it("shows live totals next to the backtest once there is enough", async () => {
    const record = {
      signals: 41, symbols: 15, from: "2027-01-04", to: "2027-04-01", winRatePct: 50, avgReturnPct: 1,
      edgePct: 0.4, edgeLowPct: -1, edgeHighPct: 1.8, verdict: "unproven" as const,
    };
    show({ ...log, setups: { ...log.setups, trend_dip: { finished: 41, skipped: 3, result: { record, optionTrades: 33, optionReturnPct: -4 } } } });
    expect(await screen.findByText("+0.40%")).toBeInTheDocument();
    expect(screen.getByText("No proven edge")).toBeInTheDocument();
    expect(screen.getByText("−4.0%")).toBeInTheDocument();
    expect(screen.getByText(/two agree so far/)).toBeInTheDocument();
  });

  it("offers a retry after a failure", async () => {
    vi.spyOn(global, "fetch")
      .mockResolvedValueOnce({ ok: false, status: 502 } as Response)
      .mockResolvedValueOnce({ ok: true, json: async () => log } as Response);
    render(<PaperTrades locale="en" />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("+5.4%")).toBeInTheDocument();
  });
});
