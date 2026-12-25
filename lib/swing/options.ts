import type { OptionIdea, OptionPricing, SwingWarning, TradePlan } from "@/lib/swing/types";
import type { PriceCandle } from "@/lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;
export const YEAR_DAYS = 365;
export const RISK_FREE_RATE = 0.04;

export const TARGET_DAYS_TO_EXPIRY = 45;
const MIN_DAYS_TO_EXPIRY = 30;
const MAX_DAYS_TO_EXPIRY = 75;
/** Calendar days assumed to pass before the stop or target is hit. */
const DAYS_TO_OUTCOME = 7;
export const WIDE_SPREAD_PCT = 10;
const THIN_OPEN_INTEREST = 100;
/** The recorded study in docs/option-study.md tests these two numbers. Changing them restarts it. */
const EXPENSIVE_VOLATILITY_RATIO = 1.3;
const CHEAP_VOLATILITY_RATIO = 0.9;

export interface CallQuote {
  strike: number;
  bid: number;
  ask: number;
  openInterest: number;
}

/** Abramowitz & Stegun 26.2.17; accurate to about 1e-7. */
function normalCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const tail =
    Math.exp((-x * x) / 2) *
    0.3989422804 *
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - tail : tail;
}

/** Black-Scholes call price. */
export function callPrice(price: number, strike: number, days: number, volatility: number): number {
  const years = days / YEAR_DAYS;
  if (years <= 0 || volatility <= 0) {
    return Math.max(0, price - strike);
  }
  const spread = volatility * Math.sqrt(years);
  const d1 = (Math.log(price / strike) + (RISK_FREE_RATE + (volatility * volatility) / 2) * years) / spread;
  return price * normalCdf(d1) - strike * Math.exp(-RISK_FREE_RATE * years) * normalCdf(d1 - spread);
}

/** Change in the call's price for a $1 rise in the stock. */
export function callDelta(price: number, strike: number, days: number, volatility: number): number {
  const bump = price * 0.0005;
  return (
    (callPrice(price + bump, strike, days, volatility) - callPrice(price - bump, strike, days, volatility)) / (2 * bump)
  );
}

/** Value the call loses over the next calendar day, as a positive number. */
export function callDailyDecay(price: number, strike: number, days: number, volatility: number): number {
  return callPrice(price, strike, days, volatility) - callPrice(price, strike, days - 1, volatility);
}

export function ratePricing(volatilityRatio: number): OptionPricing {
  if (volatilityRatio > EXPENSIVE_VOLATILITY_RATIO) {
    return "expensive";
  }
  return volatilityRatio < CHEAP_VOLATILITY_RATIO ? "cheap" : "normal";
}

/** Volatility that explains an option's price. Yahoo's own figure is unreliable outside market hours. */
export function impliedVolatility(optionPrice: number, price: number, strike: number, days: number): number | null {
  let low = 0.01;
  let high = 5;
  if (optionPrice <= callPrice(price, strike, days, low) || optionPrice >= callPrice(price, strike, days, high)) {
    return null;
  }
  for (let step = 0; step < 50; step += 1) {
    const middle = (low + high) / 2;
    if (callPrice(price, strike, days, middle) < optionPrice) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return (low + high) / 2;
}

/** Annualized volatility of the last `period` daily moves. */
export function realizedVolatility(candles: PriceCandle[], endIndex: number, period: number): number {
  const start = Math.max(1, endIndex - period + 1);
  let sum = 0;
  for (let index = start; index <= endIndex; index += 1) {
    sum += Math.log(candles[index].close / candles[index - 1].close) ** 2;
  }
  return Math.sqrt((252 * sum) / Math.max(1, endIndex - start + 1));
}

export function daysUntil(date: Date, now: number): number {
  return (date.getTime() - now) / DAY_MS;
}

/** Usable expirations, closest to the target first. */
export function rankExpirations(expirations: Date[], now: number): Date[] {
  const usable = expirations.filter((date) => {
    const days = daysUntil(date, now);
    return days >= MIN_DAYS_TO_EXPIRY && days <= MAX_DAYS_TO_EXPIRY;
  });
  const distance = (date: Date) => Math.abs(daysUntil(date, now) - TARGET_DAYS_TO_EXPIRY);
  return usable.sort((left, right) => distance(left) - distance(right));
}

export function pickExpiration(expirations: Date[], now: number): Date | null {
  return rankExpirations(expirations, now)[0] ?? null;
}

/** The quoted call closest to the stock price, or null when none is within 5%. */
export function pickAtTheMoneyCall<T extends { strike: number; bid: number; ask: number }>(
  calls: T[],
  price: number,
): T | null {
  const call = calls
    .filter((candidate) => candidate.bid > 0 && candidate.ask >= candidate.bid)
    .sort((left, right) => Math.abs(left.strike - price) - Math.abs(right.strike - price))[0];
  return call && Math.abs(call.strike / price - 1) <= 0.05 ? call : null;
}

/** At-the-money call for the plan, or null when the market shows no usable quote. */
export function buildOptionIdea(input: {
  calls: CallQuote[];
  expiration: Date;
  price: number;
  plan: TradePlan;
  usualVolatility: number;
  now: number;
}): { option: OptionIdea; quote: { bid: number; ask: number }; warnings: SwingWarning[] } | null {
  const { calls, expiration, price, plan, usualVolatility, now } = input;
  const call = pickAtTheMoneyCall(calls, price);
  if (!call) {
    return null;
  }

  const days = daysUntil(expiration, now);
  const mid = (call.bid + call.ask) / 2;
  const volatility = impliedVolatility(mid, price, call.strike, days);
  if (volatility === null) {
    return null;
  }

  const spreadPct = (100 * (call.ask - call.bid)) / mid;
  const profitAt = (level: number) => 100 * (callPrice(level, call.strike, days - DAYS_TO_OUTCOME, volatility) - mid);
  const warnings: SwingWarning[] = [];
  const volatilityRatio = volatility / usualVolatility;
  const pricing = ratePricing(volatilityRatio);
  if (pricing === "expensive") {
    warnings.push("expensive_options");
  }
  if (spreadPct > WIDE_SPREAD_PCT) {
    warnings.push("wide_spread");
  }
  if (call.openInterest < THIN_OPEN_INTEREST) {
    warnings.push("thin_options");
  }

  return {
    option: {
      expiration: expiration.toISOString().slice(0, 10),
      strike: call.strike,
      mid,
      spreadPct,
      openInterest: call.openInterest,
      impliedVolatility: volatility,
      volatilityRatio,
      pricing,
      delta: 100 * callDelta(price, call.strike, days, volatility),
      thetaPerDay: 100 * callDailyDecay(price, call.strike, days, volatility),
      breakeven: call.strike + mid,
      costPerContract: 100 * mid,
      profitAtTarget: profitAt(plan.target),
      lossAtStop: profitAt(plan.stop),
    },
    quote: { bid: call.bid, ask: call.ask },
    warnings,
  };
}
