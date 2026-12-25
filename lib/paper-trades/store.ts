import type postgres from "postgres";
import type { OptionQuote, PaperRun, PaperTrade } from "@/lib/paper-trades/types";

type Sql = postgres.Sql | postgres.TransactionSql;

export type StoredTrade = PaperTrade & { id: number };
export type StoredQuote = OptionQuote & { tradeId: number };

/** Dates are read as text: the driver would otherwise turn them into local timestamps. */
export function readRuns(sql: Sql): Promise<PaperRun[]> {
  return sql<PaperRun[]>`
    select session_date::text as "sessionDate", rules_version as "rulesVersion",
      missing_symbols as "missingSymbols", checked_late as "checkedLate"
    from paper_runs order by session_date`;
}

export async function readTrades(sql: Sql): Promise<StoredTrade[]> {
  const rows = await sql<Array<Omit<StoredTrade, "plan"> & StoredTrade["plan"]>>`
    select id, rules_version as "rulesVersion", symbol, setup_id as "setupId", signal_date::text as "signalDate",
      recorded_late as "recordedLate", display_name as "displayName", signal_close as "signalClose",
      max_entry as "maxEntry", stop, target, sell_by::text as "exitDate", checks, warnings,
      next_earnings::text as "nextEarnings", earnings_known as "earningsKnown", option_idea as "option",
      status, reason, entry_date::text as "entryDate", entry, last_date::text as "lastDate",
      last_close as "lastClose", days_held as "daysHeld", exit_price as "exitPrice", closed_on::text as "closedOn",
      return_pct as "returnPct", hold_pct as "holdPct", missing_day::text as "missingDay",
      price_factor as "priceFactor"
    from paper_trades order by signal_date, id`;
  return rows.map(({ signalClose, maxEntry, stop, target, ...trade }) => ({
    ...trade,
    plan: { signalClose, maxEntry, stop, target },
  }));
}

export function readQuotes(sql: Sql): Promise<StoredQuote[]> {
  return sql<StoredQuote[]>`
    select trade_id as "tradeId", session_date::text as "sessionDate", bid, ask
    from paper_option_quotes order by session_date`;
}

export async function saveRun(sql: Sql, run: PaperRun): Promise<void> {
  await sql`
    insert into paper_runs (session_date, rules_version, missing_symbols, checked_late)
    values (${run.sessionDate}, ${run.rulesVersion}, ${run.missingSymbols}, ${run.checkedLate})
    on conflict (session_date) do update set missing_symbols = excluded.missing_symbols`;
}

/** Returns the new trade's id, or null when another run already saved the same setup. */
export async function insertTrade(sql: Sql, trade: PaperTrade): Promise<number | null> {
  const { plan } = trade;
  const [row] = await sql<{ id: number }[]>`
    insert into paper_trades (
      rules_version, symbol, setup_id, signal_date, recorded_late, display_name,
      signal_close, max_entry, stop, target, sell_by, checks, warnings, next_earnings, earnings_known, option_idea
    ) values (
      ${trade.rulesVersion}, ${trade.symbol}, ${trade.setupId}, ${trade.signalDate}, ${trade.recordedLate},
      ${trade.displayName}, ${plan.signalClose}, ${plan.maxEntry}, ${plan.stop}, ${plan.target}, ${trade.exitDate},
      ${sql.json(trade.checks as unknown as postgres.JSONValue)}, ${trade.warnings}, ${trade.nextEarnings},
      ${trade.earningsKnown}, ${trade.option && sql.json(trade.option as unknown as postgres.JSONValue)}
    )
    on conflict (rules_version, symbol, setup_id, signal_date) do nothing
    returning id`;
  return row?.id ?? null;
}

/** Only touches trades that have not ended, so a result never changes once it is in. */
export async function saveProgress(sql: Sql, id: number, trade: PaperTrade): Promise<void> {
  await sql`
    update paper_trades set
      status = ${trade.status}, reason = ${trade.reason}, entry_date = ${trade.entryDate}, entry = ${trade.entry},
      last_date = ${trade.lastDate}, last_close = ${trade.lastClose}, days_held = ${trade.daysHeld},
      exit_price = ${trade.exitPrice}, closed_on = ${trade.closedOn}, return_pct = ${trade.returnPct},
      missing_day = ${trade.missingDay}, price_factor = ${trade.priceFactor}
    where id = ${id} and status in ('waiting', 'open')`;
}

export async function saveHoldReturn(sql: Sql, id: number, holdPct: number): Promise<void> {
  await sql`update paper_trades set hold_pct = ${holdPct} where id = ${id} and status = 'finished'`;
}

/** The first quote of an evening is kept, so running twice changes nothing. */
export async function saveQuote(sql: Sql, tradeId: number, quote: OptionQuote): Promise<void> {
  await sql`
    insert into paper_option_quotes (trade_id, session_date, bid, ask)
    values (${tradeId}, ${quote.sessionDate}, ${quote.bid}, ${quote.ask})
    on conflict (trade_id, session_date) do nothing`;
}
