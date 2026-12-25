import { getSql } from "@/lib/db";
import { getNewYorkDateKey, getNewYorkHour } from "@/lib/indicators";
import { followTrade, WAITING } from "@/lib/paper-trades/follow";
import * as store from "@/lib/paper-trades/store";
import type { OptionQuote, PaperRun, PaperTrade } from "@/lib/paper-trades/types";
import { holdReturnPct } from "@/lib/swing/backtest";
import { isTradingDay } from "@/lib/swing/calendar";
import { buildCard, findSignal, loadHistories, mapLimited, type Quote } from "@/lib/swing/service";
import { buildDailySeries, RULES_VERSION, SWING_SETUP_IDS } from "@/lib/swing/setups";
import type { DailySeries } from "@/lib/swing/types";
import type { PriceCandle } from "@/lib/types";
import { WATCHLIST_SYMBOLS } from "@/lib/watchlist";
import { fetchCalls, fetchQuoteSnapshots } from "@/lib/yahoo";

/** An hour after the close, when the daily candle has settled. */
const EARLIEST_HOUR = 17;
/** With fewer days than this, a stock's average pace is mostly the logged trade itself. */
const MIN_SESSIONS_FOR_HOLDING = 20;

interface History {
  series: DailySeries;
  byDate: Map<string, PriceCandle>;
}

export type PaperRunResult =
  | { status: "skipped"; reason: "market_closed" | "too_early" | "prices_not_ready" }
  | { status: "recorded"; session: string; recorded: number; ended: number; lateDays: string[]; missingSymbols: string[] };

const isLive = (trade: PaperTrade) => trade.status === "waiting" || trade.status === "open";

function toHistory(series: DailySeries): History {
  return { series, byDate: new Map(series.candles.map((candle) => [getNewYorkDateKey(candle.time), candle])) };
}

/** The prices as they stood after `date`, so a missed day is judged without later information. */
function seriesUntil({ series }: History, date: string): DailySeries {
  const end = series.candles.findIndex((candle) => getNewYorkDateKey(candle.time) > date);
  return end === -1 ? series : buildDailySeries(series.candles.slice(0, end));
}

/** Which days still need checking, and for which stocks. */
function planDays(runs: PaperRun[], sessions: string[], today: string, symbols: string[]): PaperRun[] {
  const runByDate = new Map(runs.map((run) => [run.sessionDate, run]));
  const firstRun = runs.find((run) => run.rulesVersion === RULES_VERSION);
  // Nothing before the first run with these rules is ever filled in: those results would not be a fair test.
  const startedOn = firstRun?.sessionDate ?? today;
  return sessions
    .filter((date) => date >= startedOn)
    .flatMap((date) => {
      const run = runByDate.get(date);
      if (!run) {
        return [{ sessionDate: date, rulesVersion: RULES_VERSION, missingSymbols: symbols, checkedLate: date < today }];
      }
      return run.rulesVersion === RULES_VERSION && run.missingSymbols.length > 0 ? [run] : [];
    });
}

/** Days missed just before the rules changed. The old rules are gone, so these stay empty. */
function lostDays(runs: PaperRun[], sessions: string[], today: string, symbols: string[]): PaperRun[] {
  const lastRun = runs.at(-1);
  if (!lastRun || runs.some((run) => run.rulesVersion === RULES_VERSION)) {
    return [];
  }
  return sessions
    .filter((date) => date > lastRun.sessionDate && date < today)
    .map((date) => ({ sessionDate: date, rulesVersion: lastRun.rulesVersion, missingSymbols: symbols, checkedLate: true }));
}

async function fetchContractQuote(trade: PaperTrade, today: string): Promise<OptionQuote | null> {
  if (!trade.option) {
    return null;
  }
  const { expiration, strike } = trade.option;
  try {
    const calls = await fetchCalls(trade.symbol, new Date(`${expiration}T00:00:00Z`));
    const call = calls.find((candidate) => candidate.strike === strike && candidate.bid > 0 && candidate.ask >= candidate.bid);
    return call ? { sessionDate: today, bid: call.bid, ask: call.ask } : null;
  } catch (error) {
    console.error(`Option quote failed for ${trade.symbol}`, error);
    return null;
  }
}

/**
 * Records today's cards and moves every logged trade forward. Everything is saved in one
 * transaction and worked out from prices each time, so running it twice changes nothing.
 */
export async function runPaperLog(now: number = Date.now()): Promise<PaperRunResult> {
  const nowIso = new Date(now).toISOString();
  const today = getNewYorkDateKey(nowIso);
  if (!isTradingDay(today)) {
    return { status: "skipped", reason: "market_closed" };
  }
  // Midnight is formatted as hour 24.
  if (getNewYorkHour(nowIso) % 24 < EARLIEST_HOUR) {
    return { status: "skipped", reason: "too_early" };
  }

  const sql = getSql();
  const runs = await store.readRuns(sql);
  const trades: PaperTrade[] = await store.readTrades(sql);
  const live = trades.filter(isLive);
  const symbols: string[] = [...WATCHLIST_SYMBOLS];
  const [loaded, quotes] = await Promise.all([
    // Includes stocks that left the watchlist while a trade was running.
    loadHistories([...new Set([...symbols, ...live.map((trade) => trade.symbol)])]),
    fetchQuoteSnapshots(symbols).catch((error): Quote[] | null => {
      console.error("Quotes failed for the paper-trade log", error);
      return null;
    }),
  ]);
  const quoteBySymbol = new Map(quotes?.map((quote) => [quote.symbol, quote]));
  const histories = new Map(loaded.flatMap(({ symbol, series }) => (series ? [[symbol, toHistory(series)] as const] : [])));
  const upToDate = [...histories.values()].filter(({ byDate }) => byDate.has(today)).length;
  if (upToDate * 2 < symbols.length) {
    return { status: "skipped", reason: "prices_not_ready" };
  }

  // A day counts as a session when any stock has a price for it, which also handles unplanned closures.
  const sessions = [...new Set([...histories.values()].flatMap(({ byDate }) => [...byDate.keys()]))]
    .filter((date) => date <= today && isTradingDay(date))
    .sort();
  const follow = (trade: PaperTrade) => {
    const progress = followTrade(trade, histories.get(trade.symbol)?.byDate ?? new Map(), sessions);
    // One failed download says nothing about the trade; only a long silence ends it.
    if (histories.has(trade.symbol) || progress.status === "unresolved") {
      Object.assign(trade, progress);
    }
  };

  for (const trade of live) {
    if (trade.rulesVersion === RULES_VERSION) {
      follow(trade);
    } else {
      // Finishing it with different rules would mix two tests.
      Object.assign(trade, { status: "unresolved", reason: "rules_changed", closedOn: today, returnPct: null });
    }
  }

  const checkedRuns: PaperRun[] = [];
  const newTrades: PaperTrade[] = [];
  const newQuotes = new Map<PaperTrade, OptionQuote>();
  for (const day of planDays(runs, sessions, today, symbols)) {
    const { sessionDate } = day;
    const late = sessionDate < today;
    const ready = day.missingSymbols.filter((symbol) => histories.get(symbol)?.byDate.has(sessionDate));
    checkedRuns.push({ ...day, missingSymbols: day.missingSymbols.filter((symbol) => !ready.includes(symbol)) });

    const signals = ready.flatMap((symbol) => {
      const series = seriesUntil(histories.get(symbol) as History, sessionDate);
      return SWING_SETUP_IDS.flatMap((setupId) => {
        const signal = findSignal(symbol, setupId, series);
        // One trade at a time per stock and setup, judged by what the log itself holds.
        const busy = trades.some(
          (trade) =>
            trade.symbol === symbol &&
            trade.setupId === setupId &&
            (isLive(trade) || (trade.closedOn as string) > sessionDate),
        );
        return signal && !busy ? [{ signal, series }] : [];
      });
    });
    const found = await mapLimited(signals, async ({ signal, series }) => {
      const quote = quoteBySymbol.get(signal.symbol);
      const base = { ...WAITING, id: null, rulesVersion: RULES_VERSION, recordedLate: late, holdPct: null };
      if (late) {
        const displayName = quote?.longName ?? quote?.shortName ?? signal.symbol;
        const unknown = { option: null, nextEarnings: null, warnings: ["no_option_quote" as const], earningsKnown: false };
        return { trade: { ...base, ...signal, ...unknown, displayName }, optionQuote: null };
      }
      const { card, optionQuote } = await buildCard(signal, series, quote, now);
      return { trade: { ...base, ...card, earningsKnown: quote !== undefined }, optionQuote };
    });
    for (const { trade, optionQuote } of found) {
      follow(trade);
      trades.push(trade);
      newTrades.push(trade);
      if (optionQuote) {
        newQuotes.set(trade, { sessionDate: today, ...optionQuote });
      }
    }
  }

  // After a split the contract itself is rewritten, so its old strike no longer identifies it.
  const quotable = live.filter(
    (trade) => trade.priceFactor === 1 && (isLive(trade) || (trade.status === "finished" && trade.closedOn === today)),
  );
  await mapLimited(quotable, async (trade) => {
    const quote = await fetchContractQuote(trade, today);
    if (quote) {
      newQuotes.set(trade, quote);
    }
  });

  const startedOn = runs.find((run) => run.rulesVersion === RULES_VERSION)?.sessionDate ?? today;
  const logged = trades.filter((trade) => trade.status === "finished" && trade.rulesVersion === RULES_VERSION);
  for (const trade of logged) {
    const period = histories.get(trade.symbol)?.series.candles.filter((candle) => getNewYorkDateKey(candle.time) >= startedOn);
    if (period && period.length >= MIN_SESSIONS_FOR_HOLDING) {
      trade.holdPct = holdReturnPct(period, trade.daysHeld);
    }
  }

  await sql.begin(async (transaction) => {
    for (const run of [...lostDays(runs, sessions, today, symbols), ...checkedRuns]) {
      await store.saveRun(transaction, run);
    }
    for (const trade of newTrades) {
      trade.id = await store.insertTrade(transaction, trade);
    }
    for (const trade of [...live, ...newTrades]) {
      if (trade.id !== null) {
        await store.saveProgress(transaction, trade.id, trade);
      }
    }
    for (const [trade, quote] of newQuotes) {
      if (trade.id !== null) {
        await store.saveQuote(transaction, trade.id, quote);
      }
    }
    for (const trade of logged) {
      if (trade.id !== null && trade.holdPct !== null) {
        await store.saveHoldReturn(transaction, trade.id, trade.holdPct);
      }
    }
  });

  return {
    status: "recorded",
    session: today,
    recorded: newTrades.filter((trade) => trade.id !== null).length,
    ended: [...live, ...newTrades].filter((trade) => !isLive(trade)).length,
    lateDays: checkedRuns.filter((run) => run.sessionDate < today).map((run) => run.sessionDate),
    missingSymbols: checkedRuns.find((run) => run.sessionDate === today)?.missingSymbols ?? [],
  };
}
