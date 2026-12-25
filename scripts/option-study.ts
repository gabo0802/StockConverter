/* Runs the test written down in docs/option-study.md on the saved quotes: npm run option-study */
import { getSql, isDatabaseConfigured } from "@/lib/db";
import { getOptionStudyStatus } from "@/lib/option-study/status";
import {
  buildTrades,
  compareGroup,
  MIN_PERIODS,
  MIN_SYMBOLS_PER_GROUP,
  MIN_TRADES_PER_GROUP,
  USEFUL_DIFFERENCE,
  type StudyDay,
  type StudyQuote,
  type StudyTrade,
  type StudyVerdict,
} from "@/lib/option-study/study";
import { formatPercent } from "@/lib/swing/copy";
import type { OptionPricing } from "@/lib/swing/types";

const VERDICTS: Record<StudyVerdict, string> = {
  too_early: "TOO EARLY. There is not enough data for any conclusion, so ignore the numbers above.",
  helps: "HELPS. Strong evidence that these did better than the other options bought the same day.",
  leans_better: "NOT PROVEN. Leans better, but luck or a single stock could explain it.",
  no_useful_difference: `NO USEFUL DIFFERENCE. Any effect is smaller than ${USEFUL_DIFFERENCE} points of what you pay.`,
  unclear: "UNCLEAR. The range is still too wide to say either way.",
  leans_worse: "NOT PROVEN. Leans worse, but luck or a single stock could explain it.",
  hurts: "HURTS. Strong evidence that these did worse than the other options bought the same day.",
};

function average(trades: StudyTrade[], value: (trade: StudyTrade) => number): string {
  return trades.length > 0 ? formatPercent(trades.reduce((sum, trade) => sum + value(trade), 0) / trades.length) : "-";
}

function printComparison(trades: StudyTrade[], group: OptionPricing, heading: string) {
  const result = compareGroup(trades, group);
  console.log(`\n${heading}`);
  console.log(
    `  Two-week periods ${result.periods} (needs ${MIN_PERIODS}) | purchases ${result.trades.group} and ${result.trades.others} (${MIN_TRADES_PER_GROUP} each) | stocks ${result.symbols.group} and ${result.symbols.others} (${MIN_SYMBOLS_PER_GROUP} each)`,
  );
  if (result.periods > 1) {
    console.log(
      `  Difference ${formatPercent(result.difference)} of what you pay, likely ${formatPercent(result.low)} to ${formatPercent(result.high)}`,
    );
  }
  console.log(`  ${VERDICTS[result.verdict]}`);
}

async function main() {
  if (!isDatabaseConfigured()) {
    console.log("DATABASE_URL is not set, so there is nothing to study yet. See readme.md.");
    return;
  }
  const sql = getSql();
  try {
    const status = await getOptionStudyStatus();
    if (status.state !== "recording") {
      console.log("Too early: no quotes have been saved yet.");
      return;
    }
    const days = await sql<StudyDay[]>`
      select symbol, day::text, stock_price as price, previous_close as "previousClose", volatility_252 as "yearVolatility"
      from option_days where stock_price is not null`;
    const quotes = await sql<StudyQuote[]>`
      select c.symbol, q.day::text, c.id as "contractId", c.expiration::text, c.strike, q.stock_price as price, q.bid, q.ask
      from option_quotes q join option_contracts c on c.id = q.contract_id`;
    const { trades, running, noExitQuote, split, wideSpread } = buildTrades(days, quotes);

    console.log(`Saved ${status.daysRecorded} days, ${status.firstDay} to ${status.lastDay}; ${status.missedDays} missed.`);
    console.log(
      `Purchases: ${trades.length} finished, ${running} still running. Left out: ${wideSpread} with a wide spread, ${noExitQuote} without a selling price, ${split} across a stock split.`,
    );
    console.log("\nAverages (the option part is what is left after removing the stock's own move):");
    console.table(
      Object.fromEntries(
        (["cheap", "normal", "expensive"] as const).map((label) => {
          const group = trades.filter((trade) => trade.label === label);
          return [
            label,
            {
              purchases: group.length,
              stock: average(group, (trade) => trade.stockPct),
              "option return": average(group, (trade) => trade.returnPct),
              "option part": average(group, (trade) => trade.optionPct),
            },
          ];
        }),
      ),
    );
    printComparison(trades, "cheap", "MAIN QUESTION: cheap options against the others bought the same day");
    printComparison(trades, "expensive", "Side question: expensive options against the others bought the same day");
    if (!status.ready) {
      console.log(`\nFirst verdict possible around ${status.readyOn}.`);
    }
  } finally {
    await sql.end();
  }
}

void main();
