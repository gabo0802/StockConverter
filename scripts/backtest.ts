/*
 * Re-measures every setup and rewrites lib/swing/records.json, which the site
 * shows next to each signal. Run it after changing any rule: npm run backtest
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { STRATEGY_LABELS } from "@/lib/constants";
import { backtestHourly, backtestSwing, summarize, summarizeSwing } from "@/lib/swing/backtest";
import type { HourlyOutcome, SwingOutcome } from "@/lib/swing/backtest";
import { SWING_SETUP_IDS } from "@/lib/swing/setups";
import type { StrategyId } from "@/lib/types";
import { WATCHLIST_SYMBOLS } from "@/lib/watchlist";
import { fetchDailyCandles, fetchHourlyCandles } from "@/lib/yahoo";

const EXTRA_SYMBOLS =
  "IWM DIA JPM V MA UNH JNJ PG HD KO PEP COST AVGO CRM ORCL ADBE QCOM TXN DIS BA CAT GE NKE SBUX MCD GS C WFC PFE MRK ABBV T VZ CSCO IBM F GM UBER PLTR COIN".split(" ");
const DAILY_LOOKBACK_DAYS = 12 * 365;
const HOURLY_LOOKBACK_DAYS = 725;
const PARALLEL_REQUESTS = 4;

async function main() {
  const watchlist = new Set<string>(WATCHLIST_SYMBOLS);
  const queue = [...WATCHLIST_SYMBOLS, ...EXTRA_SYMBOLS];
  const swing: Array<SwingOutcome & { setupId: string }> = [];
  const hourly: HourlyOutcome[] = [];

  async function worker() {
    for (let symbol = queue.shift(); symbol; symbol = queue.shift()) {
      const daily = await fetchDailyCandles(symbol, DAILY_LOOKBACK_DAYS);
      for (const setupId of SWING_SETUP_IDS) {
        swing.push(...backtestSwing(symbol, daily, setupId).map((outcome) => ({ ...outcome, setupId })));
      }
      if (watchlist.has(symbol)) {
        hourly.push(...backtestHourly(symbol, await fetchHourlyCandles(symbol, HOURLY_LOOKBACK_DAYS), daily));
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, worker));

  const strategyIds = Object.keys(STRATEGY_LABELS) as StrategyId[];
  const records = {
    generatedAt: new Date().toISOString(),
    swing: Object.fromEntries(
      SWING_SETUP_IDS.map((id) => [id, summarizeSwing(swing.filter((outcome) => outcome.setupId === id))]),
    ),
    hourly: Object.fromEntries(
      strategyIds.map((id) => [id, summarize(hourly.filter((outcome) => outcome.strategyId === id))]),
    ),
  };

  const rounded = JSON.stringify(
    records,
    (_, value) => (typeof value === "number" ? Number(value.toFixed(2)) : value),
    2,
  );
  writeFileSync(path.join(import.meta.dirname, "../lib/swing/records.json"), `${rounded}\n`);

  for (const entries of [records.swing, records.hourly]) {
    console.table(
      Object.fromEntries(
        Object.entries(entries).map(([id, record]) => [
          id,
          record && {
            signals: record.signals,
            win: `${record.winRatePct.toFixed(0)}%`,
            avg: `${record.avgReturnPct.toFixed(2)}%`,
            edge: `${record.edgePct.toFixed(2)}%`,
            range: `${record.edgeLowPct.toFixed(2)} to ${record.edgeHighPct.toFixed(2)}`,
            verdict: record.verdict,
          },
        ]),
      ),
    );
  }
}

void main();
