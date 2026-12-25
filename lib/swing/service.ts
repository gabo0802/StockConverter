import { getNewYorkDateKey } from "@/lib/indicators";
import { addTradingDays } from "@/lib/swing/calendar";
import { buildOptionIdea, pickExpiration, realizedVolatility } from "@/lib/swing/options";
import { buildDailySeries, checkSetup, HOLD_DAYS, planTrade, simulateSetup, SWING_SETUP_IDS } from "@/lib/swing/setups";
import type { DailySeries, OpenSwingTrade, SwingBoardResponse, SwingCard, SwingSetupId, SwingWarning } from "@/lib/swing/types";
import { WATCHLIST_SYMBOLS } from "@/lib/watchlist";
import { fetchCalls, fetchDailyCandles, fetchOptionExpirations, fetchQuoteSnapshots } from "@/lib/yahoo";

/** Enough history for the 200-day average plus a year of volatility. */
const LOOKBACK_DAYS = 2 * 365;
const BOARD_TTL_MS = 10 * 60 * 1000;
const PARALLEL_REQUESTS = 6;

type Quote = Awaited<ReturnType<typeof fetchQuoteSnapshots>>[number];

async function mapLimited<T, R>(items: readonly T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await run(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL_REQUESTS, items.length) }, worker));
  return results;
}

async function findOption(symbol: string, series: DailySeries, plan: SwingCard["plan"], now: number) {
  try {
    const expiration = pickExpiration(await fetchOptionExpirations(symbol), now);
    if (!expiration) {
      return null;
    }
    return buildOptionIdea({
      calls: await fetchCalls(symbol, expiration),
      expiration,
      price: plan.signalClose,
      plan,
      usualVolatility: realizedVolatility(series.candles, series.candles.length - 1, 252),
      now,
    });
  } catch (error) {
    // The trade levels are still useful without an option quote.
    console.error(`Option lookup failed for ${symbol}`, error);
    return null;
  }
}

async function buildCard(
  symbol: string,
  setupId: SwingSetupId,
  series: DailySeries,
  quote: Quote | undefined,
  now: number,
): Promise<SwingCard | null> {
  const index = series.candles.length - 1;
  const checks = checkSetup(setupId, series, index);
  const plan = planTrade(series, index);
  if (!plan || !checks?.every((check) => check.passed)) {
    return null;
  }

  const signalDate = getNewYorkDateKey(series.candles[index].time);
  const exitDate = addTradingDays(signalDate, HOLD_DAYS);
  const idea = await findOption(symbol, series, plan, now);
  const nextEarnings = quote?.nextEarnings ? getNewYorkDateKey(quote.nextEarnings.toISOString()) : null;
  const warnings: SwingWarning[] = idea ? [...idea.warnings] : ["no_option_quote"];
  if (nextEarnings && nextEarnings > signalDate && nextEarnings <= exitDate) {
    warnings.unshift("earnings_before_exit");
  }

  return {
    symbol,
    displayName: quote?.longName ?? quote?.shortName ?? symbol,
    setupId,
    signalDate,
    exitDate,
    plan,
    checks,
    option: idea?.option ?? null,
    nextEarnings,
    warnings,
  };
}

/** The trade each setup is still in, if any. */
function findOpenTrade(symbol: string, setupId: SwingSetupId, series: DailySeries): OpenSwingTrade | null {
  const trade = simulateSetup(setupId, series).at(-1);
  if (!trade || trade.exit) {
    return null;
  }
  const { candles } = series;
  const last = candles[candles.length - 1];
  return {
    symbol,
    setupId,
    entryDate: getNewYorkDateKey(candles[trade.entryIndex].time),
    exitDate: addTradingDays(getNewYorkDateKey(candles[trade.signalIndex].time), HOLD_DAYS),
    dayNumber: candles.length - trade.entryIndex,
    entry: trade.entry,
    lastClose: last.close,
    returnPct: 100 * (last.close / trade.entry - 1),
    stop: trade.plan.stop,
    target: trade.plan.target,
  };
}

export async function buildSwingBoard(now: number = Date.now()): Promise<SwingBoardResponse> {
  const [quotes, histories] = await Promise.all([
    fetchQuoteSnapshots([...WATCHLIST_SYMBOLS]),
    mapLimited(WATCHLIST_SYMBOLS, async (symbol) => {
      try {
        return { symbol, series: buildDailySeries(await fetchDailyCandles(symbol, LOOKBACK_DAYS)) };
      } catch (error) {
        console.error(`Daily history failed for ${symbol}`, error);
        return { symbol, series: null };
      }
    }),
  ]);
  const quoteBySymbol = new Map(quotes.map((quote) => [quote.symbol, quote]));
  const loaded = histories.flatMap(({ symbol, series }) => (series?.candles.length ? [{ symbol, series }] : []));
  if (loaded.length === 0) {
    throw new Error("No daily history is available.");
  }

  const pairs = loaded.flatMap((item) => SWING_SETUP_IDS.map((setupId) => ({ ...item, setupId })));
  const openTrades = pairs.flatMap(({ symbol, series, setupId }) => findOpenTrade(symbol, setupId, series) ?? []);
  // A setup already in a trade does not open a second one, exactly as in the backtest.
  const isOpen = (symbol: string, setupId: SwingSetupId) =>
    openTrades.some((trade) => trade.symbol === symbol && trade.setupId === setupId);
  const cards = await mapLimited(
    pairs.filter(({ symbol, setupId }) => !isOpen(symbol, setupId)),
    ({ symbol, series, setupId }) => buildCard(symbol, setupId, series, quoteBySymbol.get(symbol), now),
  );

  return {
    asOf: loaded.map(({ series }) => getNewYorkDateKey(series.candles[series.candles.length - 1].time)).sort().at(-1) as string,
    symbolsScanned: loaded.length,
    failedSymbols: histories.filter(({ series }) => !series?.candles.length).map(({ symbol }) => symbol),
    cards: cards.filter((card) => card !== null),
    openTrades: openTrades.sort((left, right) => left.exitDate.localeCompare(right.exitDate)),
    generatedAt: new Date(now).toISOString(),
  };
}

let cached: { board: Promise<SwingBoardResponse>; expiresAt: number } | null = null;

export function getSwingBoard(): Promise<SwingBoardResponse> {
  const now = Date.now();
  if (!cached || cached.expiresAt <= now) {
    const entry = { board: buildSwingBoard(now), expiresAt: now + BOARD_TTL_MS };
    cached = entry;
    // Do not keep serving a failure.
    entry.board.catch(() => {
      if (cached === entry) {
        cached = null;
      }
    });
  }
  return cached.board;
}
