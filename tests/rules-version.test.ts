import { createHash } from "node:crypto";
import { buildOptionIdea, pickExpiration } from "@/lib/swing/options";
import { buildDailySeries, RULES_VERSION, simulateSetup, SWING_SETUP_IDS } from "@/lib/swing/setups";
import type { PriceCandle } from "@/lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The same made-up price history every time, wild enough to reach every kind of ending. */
function history(seed: number): PriceCandle[] {
  let state = seed;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  let close = 100;
  return Array.from({ length: 1500 }, (_, index) => {
    const surprise = random() < 0.04;
    const open = close * (1 + (surprise ? 0.05 * random() : 0.008 * (random() - 0.5)));
    close = open * (1 + 0.035 * (random() - 0.48));
    return {
      time: new Date(Date.UTC(2020, 0, 1, 14, 30) + index * DAY_MS).toISOString(),
      open,
      high: Math.max(open, close) * (1 + 0.01 * random()),
      low: Math.min(open, close) * (1 - 0.01 * random()),
      close,
      volume: surprise ? 4000 : 1000 + 500 * random(),
    };
  });
}

function fingerprint(): string {
  const trades = [11, 222, 3333].flatMap((seed) => {
    const series = buildDailySeries(history(seed));
    return SWING_SETUP_IDS.flatMap((setupId) => simulateSetup(setupId, series));
  });
  expect(trades.map((trade) => trade.exit?.reason)).toEqual(expect.arrayContaining(["stop", "target", "time"]));

  const now = Date.UTC(2026, 0, 5, 22);
  const expiration = pickExpiration([20, 35, 41, 52, 80].map((days) => new Date(now + days * DAY_MS)), now) as Date;
  const option = buildOptionIdea({
    calls: [95, 100, 105].map((strike) => ({ strike, bid: 4, ask: 4.2, openInterest: 500 })),
    expiration,
    price: 101,
    plan: { signalClose: 101, maxEntry: 102, stop: 97, target: 107 },
    usualVolatility: 0.3,
    now,
  })?.option;

  const rounded = JSON.stringify([trades, option?.strike, option?.expiration], (_, value) =>
    typeof value === "number" ? Number(value.toFixed(4)) : value,
  );
  return createHash("sha256").update(rounded).digest("hex").slice(0, 16);
}

/*
 * The paper-trade log keeps results from different rules apart by RULES_VERSION.
 * If this fails, a rule changed: raise RULES_VERSION in lib/swing/setups.ts and
 * add the new version with its fingerprint here. Never edit an existing line.
 */
const FINGERPRINTS: Record<string, string> = {
  "1": "e22efa654896a138",
};

it("raises RULES_VERSION whenever the rules behave differently", () => {
  expect(fingerprint()).toBe(FINGERPRINTS[RULES_VERSION]);
});
