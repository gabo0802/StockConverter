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

export type Quote = Awaited<ReturnType<typeof fetchQuoteSnapshots>>[number];

export async function mapLimited<T, R>(items: readonly T[], run: (item: T) => Promise<R>): Promise<R[]> {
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

export type SwingSignal = Pick<SwingCard, "symbol" | "setupId" | "signalDate" | "exitDate" | "plan" | "checks">;

/** The setup on the last candle, if it triggered there. */
export function findSignal(symbol: string, setupId: SwingSetupId, series: DailySeries): SwingSignal | null {
  // A setup already in a trade does not open a second one, exactly as in the backtest.
  if (findOpenTrade(symbol, setupId, series)) {
    return null;
  }
  const index = series.candles.length - 1;
  const checks = checkSetup(setupId, series, index);
  const plan = planTrade(series, index);
  if (!plan || !checks?.every((check) => check.passed)) {
    return null;
  }

  const signalDate = getNewYorkDateKey(series.candles[index].time);
  return { symbol, setupId, signalDate, exitDate: addTradingDays(signalDate, HOLD_DAYS), plan, checks };
}

/** Adds the option idea, earnings and warnings. The bid and ask are the ones behind the option idea. */
export async function buildCard(
  signal: SwingSignal,
  series: DailySeries,
  quote: Quote | undefined,
  now: number,
): Promise<{ card: SwingCard; optionQuote: { bid: number; ask: number } | null }> {
  const { symbol, signalDate, exitDate } = signal;
  const idea = await findOption(symbol, series, signal.plan, now);
  const nextEarnings = quote?.nextEarnings ? getNewYorkDateKey(quote.nextEarnings.toISOString()) : null;
  const warnings: SwingWarning[] = idea ? [...idea.warnings] : ["no_option_quote"];
  if (nextEarnings && nextEarnings > signalDate && nextEarnings <= exitDate) {
    warnings.unshift("earnings_before_exit");
  }

  return {
    card: {
      ...signal,
      displayName: quote?.longName ?? quote?.shortName ?? symbol,
      option: idea?.option ?? null,
      nextEarnings,
      warnings,
    },
    optionQuote: idea?.quote ?? null,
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

/** Daily prices for each symbol. One that fails has a null series. */
export function loadHistories(symbols: readonly string[]): Promise<Array<{ symbol: string; series: DailySeries | null }>> {
  return mapLimited(symbols, async (symbol) => {
    try {
      return { symbol, series: buildDailySeries(await fetchDailyCandles(symbol, LOOKBACK_DAYS)) };
    } catch (error) {
      console.error(`Daily history failed for ${symbol}`, error);
      return { symbol, series: null };
    }
  });
}

export async function buildSwingBoard(now: number = Date.now()): Promise<SwingBoardResponse> {
  const [quotes, histories] = await Promise.all([
    fetchQuoteSnapshots([...WATCHLIST_SYMBOLS]),
    loadHistories(WATCHLIST_SYMBOLS),
  ]);
  const quoteBySymbol = new Map(quotes.map((quote) => [quote.symbol, quote]));
  const loaded = histories.flatMap(({ symbol, series }) => (series?.candles.length ? [{ symbol, series }] : []));
  if (loaded.length === 0) {
    throw new Error("No daily history is available.");
  }

  const pairs = loaded.flatMap((item) => SWING_SETUP_IDS.map((setupId) => ({ ...item, setupId })));
  const openTrades = pairs.flatMap(({ symbol, series, setupId }) => findOpenTrade(symbol, setupId, series) ?? []);
  const signals = pairs.flatMap(({ symbol, series, setupId }) => {
    const signal = findSignal(symbol, setupId, series);
    return signal ? [{ signal, series }] : [];
  });
  const cards = await mapLimited(signals, async ({ signal, series }) => {
    return (await buildCard(signal, series, quoteBySymbol.get(signal.symbol), now)).card;
  });

  return {
    asOf: loaded.map(({ series }) => getNewYorkDateKey(series.candles[series.candles.length - 1].time)).sort().at(-1) as string,
    symbolsScanned: loaded.length,
    failedSymbols: histories.filter(({ series }) => !series?.candles.length).map(({ symbol }) => symbol),
    cards,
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
