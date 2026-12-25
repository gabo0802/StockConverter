import { getSql } from "@/lib/db";
import { getNewYorkDateKey } from "@/lib/indicators";
import { FOLLOW_DAYS } from "@/lib/option-study/study";
import { addTradingDays, isTradingDay } from "@/lib/swing/calendar";
import { daysUntil, impliedVolatility, rankExpirations, realizedVolatility } from "@/lib/swing/options";
import { mapLimited } from "@/lib/swing/service";
import { WATCHLIST_SYMBOLS } from "@/lib/watchlist";
import { fetchDailyCandles, fetchOptionChain } from "@/lib/yahoo";

const MAX_EXPIRATIONS = 3;
/** Strikes to save, as distance from the stock price. */
const STRIKE_TARGETS = [-0.1, -0.05, -0.025, 0, 0.025, 0.05, 0.1];
/** Any one of these answering is enough to know whether the market is open. */
const MARKET_CHECK_SYMBOLS = ["SPY", "AAPL", "BAC"];
/** Enough calendar days for a year of daily moves. */
const LOOKBACK_DAYS = 400;

type Call = Awaited<ReturnType<typeof fetchOptionChain>>["calls"][number];

interface RecordedQuote {
  contractSymbol: string;
  expiration: string;
  strike: number;
  /** Followed contracts keep their own end date; picked ones start a new one. */
  picked: boolean;
  bid: number | null;
  ask: number | null;
  openInterest: number | null;
  volume: number | null;
  impliedVolatility: number | null;
}

export interface RecorderResult {
  day: string;
  marketOpen: boolean;
  /** Symbols saved completely by this run. */
  saved: string[];
  alreadySaved: string[];
  failures: Array<{ symbol: string; error: string }>;
  quotes: number;
}

function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function positive(value: number | undefined): number | null {
  return value !== undefined && value > 0 ? value : null;
}

/** The closest call to each strike target, preferring calls that have a quote. */
export function pickCalls<T extends { strike: number; bid?: number; ask?: number }>(calls: T[], price: number): T[] {
  const quoted = calls.filter((call) => positive(call.bid) && positive(call.ask));
  const candidates = quoted.length > 0 ? quoted : calls;
  const picks = STRIKE_TARGETS.flatMap((target) => {
    const strike = price * (1 + target);
    return [...candidates].sort((left, right) => Math.abs(left.strike - strike) - Math.abs(right.strike - strike))[0] ?? [];
  });
  return [...new Set(picks)];
}

function toQuote(call: Call, price: number, now: number, picked: boolean): RecordedQuote {
  const bid = positive(call.bid);
  const ask = positive(call.ask);
  return {
    contractSymbol: call.contractSymbol,
    expiration: toDateKey(call.expiration),
    strike: call.strike,
    picked,
    bid,
    ask,
    openInterest: call.openInterest ?? null,
    volume: call.volume ?? null,
    impliedVolatility:
      bid && ask && ask >= bid
        ? impliedVolatility((bid + ask) / 2, price, call.strike, daysUntil(call.expiration, now))
        : null,
  };
}

async function fetchVolatility(symbol: string) {
  const candles = await fetchDailyCandles(symbol, LOOKBACK_DAYS);
  if (candles.length <= 252) {
    throw new Error(`only ${candles.length} daily candles`);
  }
  const last = candles.length - 1;
  return {
    previous_close: candles[last].close,
    volatility_20: realizedVolatility(candles, last, 20),
    volatility_60: realizedVolatility(candles, last, 60),
    volatility_252: realizedVolatility(candles, last, 252),
  };
}

/** Saves one stock's day. Whatever could be fetched is kept; the rest is named in `error`. */
async function recordSymbol(symbol: string, day: string, now: number): Promise<{ quotes: number; error: string | null }> {
  const sql = getSql();
  const errors: string[] = [];
  const attempt = async <T>(label: string, run: () => Promise<T>): Promise<T | null> => {
    try {
      return await run();
    } catch (error) {
      errors.push(`${label}: ${describe(error)}`);
      return null;
    }
  };

  const first = await fetchOptionChain(symbol);
  if (!first.price || !first.quotedAt || getNewYorkDateKey(first.quotedAt.toISOString()) !== day) {
    throw new Error("no stock price from today");
  }

  const followed = await sql<{ id: number; contract_symbol: string; expiration: string }[]>`
    select id, contract_symbol, expiration::text from option_contracts where symbol = ${symbol} and follow_until >= ${day}`;
  const wanted = rankExpirations(first.expirations, now).slice(0, MAX_EXPIRATIONS).map(toDateKey);
  if (wanted.length === 0) {
    errors.push("no expiration 30 to 75 days out");
  }

  const volatility = await attempt("daily history", () => fetchVolatility(symbol));
  const saved: Array<{ price: number; quotes: RecordedQuote[]; unlisted: number[] }> = [];
  for (const expiration of new Set([...wanted, ...followed.map((contract) => contract.expiration)])) {
    await attempt(`${expiration} calls`, async () => {
      const chain = await fetchOptionChain(symbol, new Date(`${expiration}T00:00:00Z`));
      // Contracts adjusted for a split or merger carry a different prefix and do not cover 100 plain shares.
      const prefix = `${symbol}${expiration.slice(2).replaceAll("-", "")}C`;
      const calls = chain.calls.filter((call) => call.contractSymbol.startsWith(prefix));
      const { price } = chain;
      if (!price || calls.length === 0) {
        throw new Error("Yahoo returned no calls");
      }
      const picks = new Set(wanted.includes(expiration) ? pickCalls(calls, price) : []);
      const following = followed.filter((contract) => contract.expiration === expiration);
      const followedSymbols = new Set(following.map((contract) => contract.contract_symbol));
      const listed = new Set(calls.map((call) => call.contractSymbol));
      saved.push({
        price,
        quotes: calls
          .filter((call) => picks.has(call) || followedSymbols.has(call.contractSymbol))
          .map((call) => toQuote(call, price, now, picks.has(call))),
        unlisted: following.filter((contract) => !listed.has(contract.contract_symbol)).map((contract) => contract.id),
      });
    });
  }

  const ids = new Map(followed.map((contract) => [contract.contract_symbol, contract.id]));
  const error = errors.length > 0 ? errors.join("; ") : null;
  const quotes = await sql.begin(async (transaction) => {
    const picked = saved.flatMap((chain) => chain.quotes.filter((quote) => quote.picked));
    if (picked.length > 0) {
      const contracts = picked.map((quote) => ({
        contract_symbol: quote.contractSymbol,
        symbol,
        expiration: quote.expiration,
        strike: quote.strike,
        first_day: day,
        follow_until: addTradingDays(day, FOLLOW_DAYS),
      }));
      const rows = await transaction<{ id: number; contract_symbol: string }[]>`
        insert into option_contracts ${transaction(contracts)}
        on conflict (contract_symbol) do update set follow_until = excluded.follow_until
        returning id, contract_symbol`;
      rows.forEach((row) => ids.set(row.contract_symbol, row.id));
    }

    const rows = saved.flatMap(({ price, quotes: listed, unlisted }) => [
      ...listed.map((quote) => ({
        contract_id: ids.get(quote.contractSymbol) as number,
        day,
        stock_price: price,
        bid: quote.bid,
        ask: quote.ask,
        open_interest: quote.openInterest,
        volume: quote.volume,
        implied_volatility: quote.impliedVolatility,
      })),
      ...unlisted.map((id) => ({
        contract_id: id,
        day,
        stock_price: price,
        bid: null,
        ask: null,
        open_interest: null,
        volume: null,
        implied_volatility: null,
      })),
    ]);
    // The first quote of the day wins, so a second run only fills gaps.
    const inserted =
      rows.length > 0
        ? await transaction`insert into option_quotes ${transaction(rows)} on conflict do nothing`
        : { count: 0 };

    const stockDay = {
      symbol,
      day,
      stock_price: first.price as number,
      previous_close: volatility?.previous_close ?? null,
      volatility_20: volatility?.volatility_20 ?? null,
      volatility_60: volatility?.volatility_60 ?? null,
      volatility_252: volatility?.volatility_252 ?? null,
      next_earnings: first.nextEarnings ? getNewYorkDateKey(first.nextEarnings.toISOString()) : null,
      quoted_at: first.quotedAt as Date,
      error,
    };
    await transaction`
      insert into option_days ${transaction(stockDay)}
      on conflict (symbol, day) do update set
        stock_price = coalesce(option_days.stock_price, excluded.stock_price),
        previous_close = coalesce(option_days.previous_close, excluded.previous_close),
        volatility_20 = coalesce(option_days.volatility_20, excluded.volatility_20),
        volatility_60 = coalesce(option_days.volatility_60, excluded.volatility_60),
        volatility_252 = coalesce(option_days.volatility_252, excluded.volatility_252),
        next_earnings = coalesce(option_days.next_earnings, excluded.next_earnings),
        quoted_at = coalesce(option_days.quoted_at, excluded.quoted_at),
        error = excluded.error`;
    return inserted.count;
  });
  return { quotes, error };
}

/** Saves every watchlist symbol not yet complete for `day`, without checking that the market is open. */
export async function recordDay(day: string, now: number): Promise<RecorderResult> {
  const sql = getSql();
  const done = new Set(
    (await sql<{ symbol: string }[]>`select symbol from option_days where day = ${day} and error is null`).map(
      (row) => row.symbol,
    ),
  );
  const result: RecorderResult = { day, marketOpen: true, saved: [], alreadySaved: [...done], failures: [], quotes: 0 };

  await mapLimited(
    WATCHLIST_SYMBOLS.filter((symbol) => !done.has(symbol)),
    async (symbol) => {
      let error: string | null;
      try {
        const recorded = await recordSymbol(symbol, day, now);
        result.quotes += recorded.quotes;
        error = recorded.error;
      } catch (cause) {
        error = describe(cause);
        // Keep anything an earlier run saved; only the reason is new.
        await sql`
          insert into option_days (symbol, day, error) values (${symbol}, ${day}, ${error})
          on conflict (symbol, day) do update set error = excluded.error`.catch((failure) =>
          console.error(`Could not save the failure for ${symbol}`, failure),
        );
      }
      if (error) {
        console.error(`Option snapshot incomplete for ${symbol}: ${error}`);
        result.failures.push({ symbol, error });
      } else {
        result.saved.push(symbol);
      }
    },
  );
  return result;
}

/** The daily job. Does nothing unless the market is trading right now. */
export async function recordOptionSnapshots(now: number = Date.now()): Promise<RecorderResult> {
  const day = getNewYorkDateKey(new Date(now).toISOString());
  // Yahoo's own state also covers early closes and unscheduled closures.
  const isOpen =
    isTradingDay(day) && (await Promise.any(MARKET_CHECK_SYMBOLS.map((symbol) => fetchOptionChain(symbol)))).marketState === "REGULAR";
  return isOpen
    ? recordDay(day, now)
    : { day, marketOpen: false, saved: [], alreadySaved: [], failures: [], quotes: 0 };
}
