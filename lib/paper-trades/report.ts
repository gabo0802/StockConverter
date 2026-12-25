import { getSql, isDatabaseConfigured } from "@/lib/db";
import { getNewYorkDateKey } from "@/lib/indicators";
import * as store from "@/lib/paper-trades/store";
import type { LoggedTrade, PaperLogResponse, PaperRun, SetupProgress } from "@/lib/paper-trades/types";
import { MIN_SIGNALS_FOR_VERDICT, summarize } from "@/lib/swing/backtest";
import { addTradingDays } from "@/lib/swing/calendar";
import { RULES_VERSION, SWING_SETUP_IDS } from "@/lib/swing/setups";
import type { SwingSetupId } from "@/lib/swing/types";
import { WATCHLIST_SYMBOLS } from "@/lib/watchlist";

/** Dips arrive in bunches, so 30 trades can come from one bad week. Eight weeks of days is the least worth reading. */
const MIN_SESSIONS_TO_JUDGE = 40;
const UNDEFINED_TABLE = "42P01";

function withQuotes(trade: store.StoredTrade, quotes: store.StoredQuote[]): LoggedTrade {
  const own = quotes.filter((quote) => quote.tradeId === trade.id);
  const on = (date: string | null) => {
    const quote = own.find(({ sessionDate }) => sessionDate === date);
    return quote ? { sessionDate: quote.sessionDate, bid: quote.bid, ask: quote.ask } : null;
  };
  const signal = on(trade.signalDate);
  const exit = trade.status === "finished" ? on(trade.closedOn) : null;
  return {
    ...trade,
    optionQuotes: { signal, latest: on(own.at(-1)?.sessionDate ?? null), exit },
    optionReturnPct: signal && exit ? 100 * (exit.bid / signal.ask - 1) : null,
  };
}

export function summarizeSetup(setupId: SwingSetupId, trades: LoggedTrade[], sessions: number): SetupProgress {
  const own = trades.filter((trade) => trade.setupId === setupId && trade.rulesVersion === RULES_VERSION);
  const finished = own.filter((trade) => trade.status === "finished");
  const outcomes = finished.flatMap(({ symbol, signalDate, returnPct, holdPct }) =>
    returnPct !== null && holdPct !== null
      ? [{ symbol, date: signalDate, returnPct, edgePct: returnPct - holdPct }]
      : [],
  );
  const optionReturns = finished.flatMap((trade) => trade.optionReturnPct ?? []);
  const record =
    outcomes.length >= MIN_SIGNALS_FOR_VERDICT && sessions >= MIN_SESSIONS_TO_JUDGE ? summarize(outcomes) : null;
  return {
    finished: finished.length,
    skipped: own.filter((trade) => trade.status === "skipped").length,
    result: record && {
      record,
      optionTrades: optionReturns.length,
      optionReturnPct:
        optionReturns.length >= MIN_SIGNALS_FOR_VERDICT
          ? optionReturns.reduce((sum, value) => sum + value, 0) / optionReturns.length
          : null,
    },
  };
}

function describeRuns(runs: PaperRun[], now: number) {
  const current = runs.filter((run) => run.rulesVersion === RULES_VERSION);
  const lastSession = current.at(-1)?.sessionDate ?? null;
  return {
    startedOn: current[0]?.sessionDate ?? null,
    lastSession,
    sessions: current.length,
    behind: lastSession !== null && addTradingDays(lastSession, 1) < getNewYorkDateKey(new Date(now).toISOString()),
    incompleteDays: runs
      .filter((run) => run.missingSymbols.length > 0)
      .map((run) => ({
        date: run.sessionDate,
        symbols: run.missingSymbols,
        wholeDay: run.missingSymbols.length >= WATCHLIST_SYMBOLS.length,
      })),
  };
}

export async function getPaperLog(now: number = Date.now()): Promise<PaperLogResponse> {
  if (!isDatabaseConfigured()) {
    return { state: "not_set_up" };
  }
  try {
    const sql = getSql();
    const runs = await store.readRuns(sql);
    const quotes = await store.readQuotes(sql);
    const trades = (await store.readTrades(sql)).map((trade) => withQuotes(trade, quotes));
    const days = describeRuns(runs, now);
    return {
      state: "ready",
      rulesVersion: RULES_VERSION,
      ...days,
      needed: { trades: MIN_SIGNALS_FOR_VERDICT, sessions: MIN_SESSIONS_TO_JUDGE },
      trades,
      setups: Object.fromEntries(
        SWING_SETUP_IDS.map((setupId) => [setupId, summarizeSetup(setupId, trades, days.sessions)]),
      ) as Record<SwingSetupId, SetupProgress>,
    };
  } catch (error) {
    // The database exists but `npm run migrate` has not been run.
    if ((error as { code?: string }).code === UNDEFINED_TABLE) {
      return { state: "not_set_up" };
    }
    throw error;
  }
}
