/* NYSE trading days. Dates are plain YYYY-MM-DD strings, handled in UTC. */

const DAY_MS = 24 * 60 * 60 * 1000;

function toKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function utc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

function nthWeekday(year: number, month: number, weekday: number, nth: number): Date {
  const first = utc(year, month, 1);
  return utc(year, month, 1 + ((weekday - first.getUTCDay() + 7) % 7) + (nth - 1) * 7);
}

function goodFriday(year: number): Date {
  // Anonymous Gregorian algorithm for Easter Sunday, minus two days.
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(utc(year, month, day).getTime() - 2 * DAY_MS);
}

/** Saturday holidays are observed on Friday, Sunday ones on Monday. */
function observed(date: Date): Date {
  const shift = date.getUTCDay() === 6 ? -1 : date.getUTCDay() === 0 ? 1 : 0;
  return new Date(date.getTime() + shift * DAY_MS);
}

function holidays(year: number): Set<string> {
  const lastMondayOfMay = new Date(nthWeekday(year, 6, 1, 1).getTime() - 7 * DAY_MS);
  const newYear = utc(year, 1, 1);
  return new Set(
    [
      // The NYSE does not close on Friday, Dec 31 when New Year's Day is a Saturday.
      ...(newYear.getUTCDay() === 6 ? [] : [observed(newYear)]),
      nthWeekday(year, 1, 1, 3),
      nthWeekday(year, 2, 1, 3),
      goodFriday(year),
      lastMondayOfMay,
      observed(utc(year, 6, 19)),
      observed(utc(year, 7, 4)),
      nthWeekday(year, 9, 1, 1),
      nthWeekday(year, 11, 4, 4),
      observed(utc(year, 12, 25)),
    ].map(toKey),
  );
}

export function isTradingDay(dateKey: string): boolean {
  const date = new Date(`${dateKey}T00:00:00Z`);
  const weekday = date.getUTCDay();
  return weekday !== 0 && weekday !== 6 && !holidays(date.getUTCFullYear()).has(dateKey);
}

/** The trading day `count` sessions after `dateKey`. */
export function addTradingDays(dateKey: string, count: number): string {
  let time = Date.parse(`${dateKey}T00:00:00Z`);
  let remaining = count;
  while (remaining > 0) {
    time += DAY_MS;
    if (isTradingDay(toKey(new Date(time)))) {
      remaining -= 1;
    }
  }
  return toKey(new Date(time));
}
