// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, vi } from "vitest";
import { SwingBoard } from "@/components/swing-board";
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

function respondWith(...responses: Array<Partial<Response>>) {
  const fetchMock = vi.spyOn(global, "fetch");
  responses.forEach((response) => fetchMock.mockResolvedValueOnce(response as Response));
}

describe("SwingBoard", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the full plan, option numbers and warnings for a new setup", async () => {
    respondWith({ ok: true, json: async () => board });
    render(<SwingBoard locale="en" />);

    expect(await screen.findByRole("heading", { name: /NVDA/ })).toBeInTheDocument();
    for (const text of ["up to $145.36", "$127.72", "$163.00", "Mon, Jan 11", "+$58", "−$11", "Expensive"]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getByText(/most you can lose/)).toHaveTextContent("$1,190 per contract");
    expect(screen.getByText("Two-day RSI is 6.2, below 10")).toBeInTheDocument();
    expect(screen.getByText(/Options are expensive right now/)).toBeInTheDocument();
    expect(screen.getByText("Could not check: TNA.")).toBeInTheDocument();
  });

  it("says plainly when nothing triggered, in Spanish too", async () => {
    respondWith({ ok: true, json: async () => ({ ...board, cards: [], failedSymbols: [] }) });
    render(<SwingBoard locale="es" />);
    expect(await screen.findByText(/Sin oportunidades nuevas al cierre/)).toBeInTheDocument();
  });

  it("offers a retry after a failure", async () => {
    respondWith({ ok: false, status: 502 }, { ok: true, json: async () => board });
    render(<SwingBoard locale="en" />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: /NVDA/ })).toBeInTheDocument();
  });
});
