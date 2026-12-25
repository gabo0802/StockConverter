// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { SwingBoard } from "@/components/swing-board";
import { useRequest } from "@/components/use-request";
import type { Locale } from "@/lib/swing/copy";
import type { SwingBoardResponse } from "@/lib/swing/types";

const board: SwingBoardResponse = {
  asOf: "2026-12-24",
  symbolsScanned: 23,
  failedSymbols: ["TNA"],
  cards: [
    {
      symbol: "NVDA",
      displayName: "NVIDIA Corporation",
      setupId: "trend_dip",
      signalDate: "2026-12-24",
      exitDate: "2027-01-11",
      plan: { signalClose: 141.83, maxEntry: 145.36, stop: 127.72, target: 163 },
      checks: [{ id: "sharp_dip", passed: true, value: 6.2 }],
      option: {
        expiration: "2027-02-19",
        strike: 140,
        mid: 11.9,
        spreadPct: 1.7,
        openInterest: 25767,
        impliedVolatility: 0.48,
        volatilityRatio: 1.4,
        pricing: "expensive",
        delta: 58,
        thetaPerDay: 10.7,
        breakeven: 151.9,
        costPerContract: 1190,
        profitAtTarget: 1450,
        lossAtStop: -723,
      },
      nextEarnings: "2027-02-24",
      warnings: ["expensive_options"],
    },
  ],
  openTrades: [],
  generatedAt: "2026-12-25T00:00:00.000Z",
};

function Board({ locale }: { locale: Locale }) {
  return <SwingBoard locale={locale} request={useRequest<SwingBoardResponse>("/api/swing")} />;
}

/** Answers the board requests in order. The chart request always fails, which must not hide the plan. */
function respondWith(...responses: Array<Partial<Response>>) {
  vi.spyOn(global, "fetch").mockImplementation(async (input) =>
    String(input).includes("/api/swing") ? (responses.shift() as Response) : ({ ok: false, json: async () => ({}) } as Response),
  );
}

describe("SwingBoard", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers({ now: Date.parse("2026-12-25T17:00:00Z"), toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the full plan, option numbers and warnings for a new setup", async () => {
    respondWith({ ok: true, json: async () => board });
    render(<Board locale="en" />);

    expect(await screen.findByRole("heading", { level: 1, name: "One new trade: NVDA call, buy Monday, sell by Jan 11." })).toBeInTheDocument();
    const plan = within(screen.getByRole("heading", { name: /NVDA, the plan/ }).closest("section") as HTMLElement);
    for (const text of ["up to $145.36", "$127.72", "$163.00", "Mon, Jan 11", "+$58", "−$11", "Expensive", "No proven edge"]) {
      expect(plan.getByText(text)).toBeInTheDocument();
    }
    expect(plan.getByText(/most you can lose/)).toHaveTextContent("$1,190 per contract");
    expect(plan.getByText("Two-day RSI is 6.2, below 10")).toBeInTheDocument();
    expect(plan.getByText(/Options are expensive right now/)).toBeInTheDocument();
    expect(plan.getByRole("link", { name: /label is not tested yet/ })).toHaveAttribute("href", "#records/options");
    expect(await plan.findByText("Could not load the chart.")).toBeInTheDocument();
    expect(screen.getByText("Could not check: TNA.")).toBeInTheDocument();
  });

  it("opens the plan of the trade that is picked, with its record and result", async () => {
    const trade = {
      symbol: "MU",
      setupId: "big_gap_up" as const,
      entryDate: "2026-12-22",
      exitDate: "2027-01-06",
      dayNumber: 3,
      entry: 790,
      lastClose: 760.19,
      returnPct: -3.8,
      stop: 700,
      target: 880,
    };
    respondWith({ ok: true, json: async () => ({ ...board, openTrades: [trade] }) });
    render(<Board locale="en" />);

    const [row] = await screen.findAllByRole("button", { name: /MU.*Big gap up.*Promising, not proven.*−3\.8%/ });
    fireEvent.click(row);
    expect(row).toHaveAttribute("aria-pressed", "true");
    const plan = within(screen.getByRole("heading", { name: /MU, day 3 of 10/ }).closest("section") as HTMLElement);
    for (const text of ["$700.00", "$880.00", "$790.00", "$760.19", "Wed, Jan 6", "Promising, not proven"]) {
      expect(plan.getByText(text)).toBeInTheDocument();
    }
  });

  it("warns that the buy has passed once the market has opened", async () => {
    vi.setSystemTime(Date.parse("2026-12-28T17:00:00Z"));
    respondWith({ ok: true, json: async () => board });
    render(<Board locale="en" />);
    expect(await screen.findByText(/Buying later is not what was tested/)).toBeInTheDocument();
  });

  it("says plainly when nothing triggered, in Spanish too", async () => {
    respondWith({ ok: true, json: async () => ({ ...board, cards: [], failedSymbols: [] }) });
    render(<Board locale="es" />);
    expect(await screen.findByText(/23 acciones revisadas al cierre del jue, 24 dic/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Nada nuevo que comprar y ninguna operación en curso.");
  });

  it("offers a retry after a failure", async () => {
    respondWith({ ok: false, status: 502, json: async () => ({}) }, { ok: true, json: async () => board });
    render(<Board locale="en" />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: /NVDA, the plan/ })).toBeInTheDocument();
  });
});
