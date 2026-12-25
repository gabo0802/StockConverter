import { addTradingDays } from "@/lib/swing/calendar";
import {
  callDelta,
  daysUntil,
  impliedVolatility,
  pickAtTheMoneyCall,
  rankExpirations,
  ratePricing,
  RISK_FREE_RATE,
  WIDE_SPREAD_PCT,
  YEAR_DAYS,
} from "@/lib/swing/options";
import { HOLD_DAYS } from "@/lib/swing/setups";
import type { OptionPricing } from "@/lib/swing/types";

/*
 * The test is written down in docs/option-study.md, before any data existed.
 * Changing a rule or number here after seeing results makes the answer worthless.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const PERIOD_DAYS = 14;
/** Extra trading days to look for a selling price when day 10 has none. */
const EXIT_GRACE_DAYS = 2;
/** The recorder keeps following a contract this long after it was last picked. */
export const FOLLOW_DAYS = HOLD_DAYS + EXIT_GRACE_DAYS;

/** About six months of purchases. */
export const MIN_PERIODS = 13;
export const MIN_TRADES_PER_GROUP = 100;
export const MIN_SYMBOLS_PER_GROUP = 8;
/** Differences smaller than this, in points of what was paid, are too small to act on. */
export const USEFUL_DIFFERENCE = 5;
const USUAL_BAR = 1.96;
const STRICT_BAR = 3;

export interface StudyDay {
  symbol: string;
  day: string;
  price: number;
  /** Last completed close, adjusted by Yahoo for any split since. */
  previousClose: number | null;
  yearVolatility: number | null;
}

export interface StudyQuote {
  symbol: string;
  day: string;
  contractId: number;
  expiration: string;
  strike: number;
  /** Stock price when the option was quoted. */
  price: number;
  bid: number | null;
  ask: number | null;
}

export interface StudyTrade {
  symbol: string;
  day: string;
  /** From the trading day before the purchase. */
  label: OptionPricing;
  /** Bought at the ask, sold at the bid, as a percentage of the ask. */
  returnPct: number;
  /** The same trade after removing what the stock's own move earned. */
  optionPct: number;
  stockPct: number;
}

export interface TradeSet {
  trades: StudyTrade[];
  /** Purchases whose selling day has not come yet. */
  running: number;
  /** Purchases left out, and why. */
  noExitQuote: number;
  split: number;
  wideSpread: number;
}

export type StudyVerdict =
  | "too_early"
  | "helps"
  | "leans_better"
  | "no_useful_difference"
  | "unclear"
  | "leans_worse"
  | "hurts";

export interface Comparison {
  verdict: StudyVerdict;
  /** Points of what was paid, compared with the other options bought the same day. */
  difference: number;
  low: number;
  high: number;
  periods: number;
  trades: { group: number; others: number };
  symbols: { group: number; others: number };
}

interface Suggestion {
  quote: StudyQuote & { bid: number; ask: number };
  label: OptionPricing;
  volatility: number;
}

/** Late morning in New York, when the recorder runs. */
function timeOf(day: string): number {
  return Date.parse(`${day}T16:30:00Z`);
}

function expirationDate(quote: StudyQuote): Date {
  return new Date(`${quote.expiration}T00:00:00Z`);
}

/** The call the site would suggest that day: closest to 45 days out, then closest to the stock price. */
function findSuggestion(day: StudyDay, quotes: StudyQuote[]): Suggestion | null {
  const now = timeOf(day.day);
  const expirations = [...new Set(quotes.map((quote) => quote.expiration))].map((key) => new Date(`${key}T00:00:00Z`));
  const expiration = rankExpirations(expirations, now)[0];
  if (!expiration || !day.yearVolatility) {
    return null;
  }
  const key = expiration.toISOString().slice(0, 10);
  const usable = quotes.filter(
    (quote): quote is Suggestion["quote"] => quote.expiration === key && quote.bid !== null && quote.ask !== null,
  );
  const quote = pickAtTheMoneyCall(usable, usable[0]?.price ?? day.price);
  if (!quote) {
    return null;
  }
  const mid = (quote.bid + quote.ask) / 2;
  const volatility = impliedVolatility(mid, quote.price, quote.strike, daysUntil(expiration, now));
  return volatility === null ? null : { quote, volatility, label: ratePricing(volatility / day.yearVolatility) };
}

/**
 * What the stock's own move earned: the gain from holding `delta` borrowed-money shares, adjusted once a day.
 * Adjusting daily matters. With one fixed delta, a stock that climbs steadily would still flatter the option.
 */
function stockPart({ quote, volatility }: Suggestion, between: StudyDay[], exit: StudyQuote): number {
  const expiration = expirationDate(quote);
  let earned = 0;
  let previous: { day: string; price: number } = quote;
  for (const next of [...between, exit]) {
    const daysLeft = daysUntil(expiration, timeOf(previous.day));
    const interest = (previous.price * RISK_FREE_RATE * (daysLeft - daysUntil(expiration, timeOf(next.day)))) / YEAR_DAYS;
    earned += callDelta(previous.price, quote.strike, daysLeft, volatility) * (next.price - previous.price - interest);
    previous = next;
  }
  return earned;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) {
      group.push(item);
    } else {
      groups.set(key(item), [item]);
    }
  }
  return groups;
}

/** Days on which the stock's recorded price no longer fits Yahoo's adjusted close, which means a split. */
function splitDays(days: StudyDay[]): string[] {
  return days.flatMap(({ day, previousClose }, index) => {
    const ratio = index > 0 && previousClose ? previousClose / days[index - 1].price : 1;
    return ratio < 0.7 || ratio > 1.4 ? [day] : [];
  });
}

/** Every purchase the study counts: the label from one trading day, the purchase on the next. */
export function buildTrades(days: StudyDay[], quotes: StudyQuote[]): TradeSet {
  const result: TradeSet = { trades: [], running: 0, noExitQuote: 0, split: 0, wideSpread: 0 };
  const lastDay = days.reduce((last, { day }) => (day > last ? day : last), "");
  const quotesBySymbolDay = groupBy(quotes, (quote) => `${quote.symbol} ${quote.day}`);
  const quoteByContractDay = new Map(quotes.map((quote) => [`${quote.contractId} ${quote.day}`, quote]));

  for (const [symbol, unsorted] of groupBy(days, (day) => day.symbol)) {
    const history = unsorted.sort((left, right) => left.day.localeCompare(right.day));
    const splits = splitDays(history);
    let previous: { day: string; suggestion: Suggestion | null } | null = null;

    for (const [index, today] of history.entries()) {
      const suggestion = findSuggestion(today, quotesBySymbolDay.get(`${symbol} ${today.day}`) ?? []);
      const label = previous && addTradingDays(previous.day, 1) === today.day ? previous.suggestion?.label : undefined;
      previous = { day: today.day, suggestion };
      if (!suggestion || !label) {
        continue;
      }

      const { quote } = suggestion;
      if ((200 * (quote.ask - quote.bid)) / (quote.ask + quote.bid) > WIDE_SPREAD_PCT) {
        result.wideSpread += 1;
        continue;
      }
      const exitDays = Array.from({ length: EXIT_GRACE_DAYS + 1 }, (_, extra) =>
        addTradingDays(today.day, HOLD_DAYS + extra),
      );
      const exits = exitDays.flatMap((day) => quoteByContractDay.get(`${quote.contractId} ${day}`) ?? []);
      const sold = exits.find((exit) => exit.bid !== null);
      const windowClosed = lastDay >= exitDays[EXIT_GRACE_DAYS];
      if (!sold && !windowClosed) {
        result.running += 1;
        continue;
      }
      // Sellers but no buyers through the whole window: the option was worth nothing.
      const exit = sold ?? exits.find((candidate) => candidate.ask !== null);
      const exitDay = exit?.day ?? exitDays[EXIT_GRACE_DAYS];
      if (splits.some((day) => day > today.day && day <= exitDay)) {
        result.split += 1;
        continue;
      }
      if (!exit) {
        result.noExitQuote += 1;
        continue;
      }
      const gain = (exit.bid ?? 0) - quote.ask;
      const between = history.slice(index + 1).filter((day) => day.day < exitDay);
      result.trades.push({
        symbol,
        day: today.day,
        label,
        returnPct: (100 * gain) / quote.ask,
        optionPct: (100 * (gain - stockPart(suggestion, between, exit))) / quote.ask,
        stockPct: 100 * (exit.price / quote.price - 1),
      });
    }
  }
  return result;
}

export function studyPeriod(day: string): number {
  return Math.floor(Date.parse(day) / (PERIOD_DAYS * DAY_MS));
}

/**
 * Average same-day difference between one group and everything else bought that day, with its
 * standard error. Purchases in the same two weeks count as one piece of evidence. Neighbouring
 * periods still share holding days, so their overlap is added when it makes the error larger.
 */
function sameDayDifference(trades: StudyTrade[], group: OptionPricing) {
  const days = [...groupBy(trades, (trade) => trade.day)].flatMap(([day, bought]) => {
    const inside = bought.filter((trade) => trade.label === group);
    const outside = bought.filter((trade) => trade.label !== group);
    if (inside.length === 0 || outside.length === 0) {
      return [];
    }
    const average = (items: StudyTrade[]) => items.reduce((sum, trade) => sum + trade.optionPct, 0) / items.length;
    return [
      {
        period: studyPeriod(day),
        difference: average(inside) - average(outside),
        weight: (inside.length * outside.length) / bought.length,
        inside,
        outside,
      },
    ];
  });
  const totalWeight = days.reduce((sum, day) => sum + day.weight, 0);
  const difference = totalWeight > 0 ? days.reduce((sum, day) => sum + day.weight * day.difference, 0) / totalWeight : 0;

  const periods = new Map<number, number>();
  for (const day of days) {
    periods.set(day.period, (periods.get(day.period) ?? 0) + day.weight * (day.difference - difference));
  }
  let own = 0;
  let overlap = 0;
  for (const [period, value] of periods) {
    own += value * value;
    overlap += 2 * value * (periods.get(period + 1) ?? 0);
  }
  const count = periods.size;
  const error =
    count > 1 ? Math.sqrt((Math.max(own, own + overlap) * count) / (count - 1)) / totalWeight : Number.POSITIVE_INFINITY;
  return {
    difference,
    error,
    periods: count,
    inside: days.flatMap((day) => day.inside),
    outside: days.flatMap((day) => day.outside),
  };
}

/** Raises a bar when there are few periods, because the error is then uncertain too (Student's t, approximated). */
function adjustBar(bar: number, periods: number): number {
  return periods > 1 ? bar + (bar ** 3 + bar) / (4 * (periods - 1)) : Number.POSITIVE_INFINITY;
}

export function compareGroup(trades: StudyTrade[], group: OptionPricing): Comparison {
  const { difference, error, periods, inside, outside } = sameDayDifference(trades, group);
  const margin = adjustBar(USUAL_BAR, periods) * error;
  const low = difference - margin;
  const high = difference + margin;
  const countSymbols = (items: StudyTrade[]) => new Set(items.map((trade) => trade.symbol)).size;
  const symbols = { group: countSymbols(inside), others: countSymbols(outside) };

  let verdict: StudyVerdict = "unclear";
  if (
    periods < MIN_PERIODS ||
    Math.min(inside.length, outside.length) < MIN_TRADES_PER_GROUP ||
    Math.min(symbols.group, symbols.others) < MIN_SYMBOLS_PER_GROUP
  ) {
    verdict = "too_early";
  } else if (low > 0 || high < 0) {
    const direction = Math.sign(difference);
    // One unusual stock must not carry the result.
    const holdsWithoutAnyStock = [...new Set(trades.map((trade) => trade.symbol))].every((symbol) => {
      const rest = sameDayDifference(trades.filter((trade) => trade.symbol !== symbol), group);
      return direction * rest.difference > adjustBar(USUAL_BAR, rest.periods) * rest.error;
    });
    const isStrong = Math.abs(difference) > adjustBar(STRICT_BAR, periods) * error && holdsWithoutAnyStock;
    if (direction > 0) {
      verdict = isStrong ? "helps" : "leans_better";
    } else {
      verdict = isStrong ? "hurts" : "leans_worse";
    }
  } else if (low > -USEFUL_DIFFERENCE && high < USEFUL_DIFFERENCE) {
    verdict = "no_useful_difference";
  }
  return {
    verdict,
    difference,
    low,
    high,
    periods,
    trades: { group: inside.length, others: outside.length },
    symbols,
  };
}
