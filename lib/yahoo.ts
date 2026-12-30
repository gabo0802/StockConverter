import YahooFinance from "yahoo-finance2";
import {
  cleanMarketCandles,
  dropFormingDailyCandle,
  dropFormingHourlyCandle,
  dropTrailingEmptyCandles,
  enrichCandles,
  sanitizeCandles,
} from "@/lib/indicators";
import { validateTicker } from "@/lib/security";
import { buildAnalysisResponse } from "@/lib/strategy-engine";
import type { AnalysisResponse, CacheStatus, PriceCandle } from "@/lib/types";
import { ANALYSIS_TTL_MS } from "@/lib/watchlist";

const DAY_MS = 24 * 60 * 60 * 1000;
/** The 200-hour average needs about 29 sessions; 75 calendar days leaves room for holidays. */
const HOURLY_LOOKBACK_DAYS = 75;

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

export class UnknownSymbolError extends Error {
  constructor(symbol: string) {
    super(`No market data found for ${symbol}. Check the ticker.`);
    this.name = "UnknownSymbolError";
  }
}
const MAX_ANALYSIS_CACHE_ENTRIES = 250;
type CachedAnalysisEntry = {
  analysis: AnalysisResponse;
  expiresAt: number;
};

const analysisCache = new Map<string, CachedAnalysisEntry>();
const analysisInflight = new Map<string, Promise<{ analysis: AnalysisResponse; source: Exclude<CacheStatus, "error" | "not_analyzed"> }>>();

function pruneAnalysisCache(now = Date.now()) {
  for (const [key, entry] of analysisCache.entries()) {
    if (entry.expiresAt <= now) {
      analysisCache.delete(key);
    }
  }
}

function enforceAnalysisCacheBound() {
  pruneAnalysisCache();
  if (analysisCache.size <= MAX_ANALYSIS_CACHE_ENTRIES) {
    return;
  }

  const overflow = analysisCache.size - MAX_ANALYSIS_CACHE_ENTRIES;
  const entriesByExpiry = [...analysisCache.entries()].sort(
    (left, right) => left[1].expiresAt - right[1].expiresAt,
  );

  for (const [key] of entriesByExpiry.slice(0, overflow)) {
    analysisCache.delete(key);
  }
}

function normalizeQuotes(
  quotes: Array<{
    date: Date;
    open: number | null;
    high: number | null;
    low: number | null;
    close: number | null;
    volume: number | null;
  }>,
) {
  return sanitizeCandles(
    quotes.map((quote) => ({
      time: quote.date.toISOString(),
      open: quote.open ?? undefined,
      high: quote.high ?? undefined,
      low: quote.low ?? undefined,
      close: quote.close ?? undefined,
      volume: quote.volume ?? undefined,
    })),
  );
}

export async function fetchQuoteSnapshots(symbols: string[]) {
  const quotes = await yahooFinance.quote(
    symbols.map((symbol) => symbol.trim().toUpperCase()),
    { return: "array" },
  );
  return quotes.map((quote) => ({
    symbol: "symbol" in quote ? quote.symbol : undefined,
    shortName: "shortName" in quote ? quote.shortName : undefined,
    longName: "longName" in quote ? quote.longName : undefined,
    regularMarketPrice: "regularMarketPrice" in quote ? quote.regularMarketPrice : undefined,
    regularMarketChangePercent: "regularMarketChangePercent" in quote ? quote.regularMarketChangePercent : undefined,
    regularMarketVolume: "regularMarketVolume" in quote ? quote.regularMarketVolume : undefined,
    marketState: "marketState" in quote ? quote.marketState : undefined,
    tradeable: "tradeable" in quote ? quote.tradeable : undefined,
    fiftyDayAverage: "fiftyDayAverage" in quote ? quote.fiftyDayAverage : undefined,
    twoHundredDayAverage: "twoHundredDayAverage" in quote ? quote.twoHundredDayAverage : undefined,
    nextEarnings: "earningsTimestampStart" in quote ? quote.earningsTimestampStart : undefined,
  }));
}

export interface Headline {
  title: string;
  url: string;
  publisher: string;
  publishedAt: Date;
}

/** News about a stock, the most closely related first. */
export async function fetchHeadlines(symbol: string): Promise<Headline[]> {
  const { news } = await yahooFinance.search(symbol, { newsCount: 10, quotesCount: 0 });
  // Yahoo lists the stocks a story is about in order, and also returns stories that never mention this one.
  const rank = (story: (typeof news)[number]) => story.relatedTickers?.indexOf(symbol) ?? -1;
  return news
    .filter((story) => rank(story) >= 0 && story.link.startsWith("https://"))
    .sort((left, right) => rank(left) - rank(right) || right.providerPublishTime.getTime() - left.providerPublishTime.getTime())
    .map((story) => ({ title: story.title, url: story.link, publisher: story.publisher, publishedAt: story.providerPublishTime }));
}

/** Completed daily candles, oldest first. */
export async function fetchDailyCandles(symbol: string, lookbackDays: number): Promise<PriceCandle[]> {
  const chart = await yahooFinance.chart(symbol, {
    period1: new Date(Date.now() - lookbackDays * DAY_MS),
    interval: "1d",
  });
  return dropFormingDailyCandle(cleanMarketCandles(normalizeQuotes(chart.quotes)).candles);
}

/** Raw regular-session hourly candles. Yahoo serves at most 730 days. */
export async function fetchHourlyCandles(symbol: string, lookbackDays: number): Promise<PriceCandle[]> {
  const chart = await yahooFinance.chart(symbol, {
    period1: new Date(Date.now() - lookbackDays * DAY_MS),
    interval: "1h",
    includePrePost: false,
  });
  return cleanMarketCandles(normalizeQuotes(chart.quotes), { regularHoursOnly: true }).candles;
}

export async function fetchOptionExpirations(symbol: string): Promise<Date[]> {
  return (await yahooFinance.options(symbol)).expirationDates;
}

export async function fetchCalls(symbol: string, expiration: Date) {
  const chain = await yahooFinance.options(symbol, { date: expiration });
  return (chain.options[0]?.calls ?? []).map((call) => ({
    strike: call.strike,
    bid: call.bid ?? 0,
    ask: call.ask ?? 0,
    openInterest: call.openInterest ?? 0,
  }));
}

/** Calls for one expiration (the nearest by default) with the stock quote Yahoo sent alongside. Gaps stay undefined. */
export async function fetchOptionChain(symbol: string, expiration?: Date) {
  const { quote, expirationDates, options } = await yahooFinance.options(symbol, expiration && { date: expiration });
  return {
    price: quote.regularMarketPrice,
    quotedAt: quote.regularMarketTime,
    marketState: quote.marketState,
    nextEarnings: "earningsTimestampStart" in quote ? quote.earningsTimestampStart : undefined,
    expirations: expirationDates,
    calls: options[0]?.calls ?? [],
  };
}

export async function fetchSymbolAnalysis(rawTicker: string): Promise<AnalysisResponse> {
  const ticker = validateTicker(rawTicker);

  const quote = await yahooFinance.quote(ticker);
  if (!quote) {
    throw new UnknownSymbolError(ticker);
  }
  const [hourlyChart, dailyChart] = await Promise.all([
    yahooFinance.chart(ticker, {
      period1: new Date(Date.now() - HOURLY_LOOKBACK_DAYS * DAY_MS),
      interval: "1h",
      includePrePost: false,
    }),
    yahooFinance.chart(ticker, {
      period1: new Date(Date.now() - 365 * DAY_MS),
      interval: "1d",
    }),
  ]);

  const rawHourly = normalizeQuotes(hourlyChart.quotes);
  const rawDaily = normalizeQuotes(dailyChart.quotes);
  const cleanedHourly = cleanMarketCandles(rawHourly, { regularHoursOnly: true, rangeThresholdPct: 0.18 });
  const cleanedDaily = cleanMarketCandles(rawDaily, { regularHoursOnly: false, rangeThresholdPct: 0.22 });
  const closedHourly = dropFormingHourlyCandle(dropTrailingEmptyCandles(cleanedHourly.candles));
  const hourly = enrichCandles(closedHourly.candles);
  const daily = enrichCandles(cleanedDaily.candles);

  if (hourly.length < 40 || daily.length < 100) {
    throw new Error(`Not enough market data is available for ${ticker}.`);
  }

  const response = buildAnalysisResponse({
    symbol: ticker,
    displayName: quote.longName ?? quote.shortName ?? ticker,
    hourly,
    daily,
    currentPrice: quote.regularMarketPrice,
  });

  const warnings = [...response.warnings];
  if (closedHourly.droppedForming) {
    warnings.push("Ignored the hourly candle that is still forming; rules use the last closed candle.");
  }
  if (cleanedHourly.removedExtendedHours > 0) {
    warnings.push(`Removed ${cleanedHourly.removedExtendedHours} extended-hours candles from intraday data.`);
  }
  if (cleanedHourly.removedSuspicious > 0 || cleanedDaily.removedSuspicious > 0) {
    warnings.push(
      `Removed ${cleanedHourly.removedSuspicious + cleanedDaily.removedSuspicious} candles that looked like bad data (a stray spike the next candle undid).`,
    );
  }

  return {
    ...response,
    warnings,
  };
}

export async function getCachedSymbolAnalysis(
  rawTicker: string,
  options?: { forceRefresh?: boolean; ttlMs?: number },
): Promise<{ analysis: AnalysisResponse; source: Exclude<CacheStatus, "error" | "not_analyzed"> }> {
  const ticker = validateTicker(rawTicker);
  const ttlMs = options?.ttlMs ?? ANALYSIS_TTL_MS;
  const forceRefresh = options?.forceRefresh ?? false;
  pruneAnalysisCache();
  const cached = analysisCache.get(ticker);
  const now = Date.now();

  if (!forceRefresh && cached && cached.expiresAt > now) {
    return { analysis: cached.analysis, source: "cached" };
  }

  const inflight = analysisInflight.get(ticker);
  if (inflight) {
    return inflight;
  }

  const promise = fetchSymbolAnalysis(ticker)
    .then((analysis) => {
      analysisCache.set(ticker, {
        analysis,
        expiresAt: Date.now() + ttlMs,
      });
      enforceAnalysisCacheBound();
      return {
        analysis,
        source: forceRefresh ? ("refreshed" as const) : ("fresh" as const),
      };
    })
    .finally(() => {
      analysisInflight.delete(ticker);
    });

  analysisInflight.set(ticker, promise);
  return promise;
}
