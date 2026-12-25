import { getSql, isDatabaseConfigured } from "@/lib/db";
import { getNewYorkDateKey } from "@/lib/indicators";
import { FOLLOW_DAYS, MIN_PERIODS, studyPeriod } from "@/lib/option-study/study";
import { addTradingDays } from "@/lib/swing/calendar";

const DAY_MS = 24 * 60 * 60 * 1000;
const PERIOD_DAYS = 14;
/** Postgres code for a table that does not exist. */
const MISSING_TABLE = "42P01";

export type OptionStudyStatus =
  | { state: "not_set_up" }
  | { state: "waiting" }
  | {
      state: "recording";
      daysRecorded: number;
      missedDays: number;
      firstDay: string;
      lastDay: string;
      /** Two trading days have gone by without a recording. */
      stalled: boolean;
      /** Stocks with something missing on the last day. */
      incompleteSymbols: string[];
      /** Earliest date the study may give a verdict. */
      readyOn: string;
      ready: boolean;
    };

/** `days` are the recorded trading days, oldest first. */
export function describeProgress(days: string[], incompleteSymbols: string[], today: string): OptionStudyStatus {
  const firstDay = days[0];
  const lastDay = days.at(-1);
  if (!firstDay || !lastDay) {
    return { state: "waiting" };
  }
  let elapsed = 1;
  for (let day = firstDay; day < lastDay; day = addTradingDays(day, 1)) {
    elapsed += 1;
  }
  // The first day only supplies labels; purchases start the day after.
  const periods = [...new Set(days.slice(1).map(studyPeriod))];
  const missing = Math.max(0, MIN_PERIODS - periods.length);
  const nextPeriod = studyPeriod(addTradingDays(lastDay, 1));
  const lastNeeded = missing > 0 ? nextPeriod + missing - (periods.includes(nextPeriod) ? 0 : 1) : periods[MIN_PERIODS - 1];
  const readyOn = addTradingDays(new Date(lastNeeded * PERIOD_DAYS * DAY_MS).toISOString().slice(0, 10), FOLLOW_DAYS);
  return {
    state: "recording",
    daysRecorded: days.length,
    missedDays: elapsed - days.length,
    firstDay,
    lastDay,
    stalled: addTradingDays(lastDay, 2) < today,
    incompleteSymbols,
    readyOn,
    ready: missing === 0 && readyOn <= lastDay,
  };
}

export async function getOptionStudyStatus(now: number = Date.now()): Promise<OptionStudyStatus> {
  if (!isDatabaseConfigured()) {
    return { state: "not_set_up" };
  }
  try {
    const sql = getSql();
    const days = await sql<{ day: string; saved: number; incomplete: string[] | null }[]>`
      select day::text, count(stock_price)::int as saved, array_agg(symbol order by symbol) filter (where error is not null) as incomplete
      from option_days group by option_days.day order by option_days.day`;
    return describeProgress(
      days.filter((row) => row.saved > 0).map((row) => row.day),
      days.at(-1)?.incomplete ?? [],
      getNewYorkDateKey(new Date(now).toISOString()),
    );
  } catch (error) {
    if ((error as { code?: string }).code === MISSING_TABLE) {
      return { state: "not_set_up" };
    }
    throw error;
  }
}
