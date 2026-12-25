"use client";

import { calendarDays, shiftDay, type MarketClock } from "@/lib/market-clock";
import { addTradingDays, isTradingDay } from "@/lib/swing/calendar";
import { formatDate, formatPercent, formatPrice, SWING_COPY, type Locale } from "@/lib/swing/copy";
import { SWING_RECORDS } from "@/lib/swing/records";
import type { CalendarTrade } from "@/lib/swing/today";
import { UI_COPY } from "@/lib/ui-copy";
import { VerdictTag } from "@/components/track-record";

interface CalendarProps {
  trades: CalendarTrade[];
  selectedKey: string | null;
  clock: MarketClock;
  locale: Locale;
  onSelect: (key: string) => void;
}

/** An arrow and a sign, so gains and losses never depend on color. */
export function Return({ value }: { value: number }) {
  return (
    <span className={value >= 0 ? "return gain" : "return loss"}>
      <span aria-hidden="true">{value >= 0 ? "▲" : "▼"}</span> {formatPercent(value)}
    </span>
  );
}

function SetupLine({ trade, locale }: { trade: CalendarTrade; locale: Locale }) {
  const record = SWING_RECORDS[trade.setupId];
  return (
    <span className="setup-line">
      <span>{SWING_COPY[locale].setups[trade.setupId].name}</span>
      {record ? <VerdictTag locale={locale} verdict={record.verdict} /> : null}
    </span>
  );
}

function datePart(dateKey: string, locale: Locale, part: Intl.DateTimeFormatOptions): string {
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString(locale === "es" ? "es" : "en-US", { timeZone: "UTC", ...part });
}

/** Wide screens: each trade is a bar from its buy day to its last sell day. */
function CalendarGrid({ trades, selectedKey, clock, locale, onSelect }: CalendarProps) {
  const copy = UI_COPY[locale];
  const dates = trades.flatMap((trade) => [trade.start, trade.end]);
  const first = [shiftDay(clock.today, -1), ...dates].sort()[0];
  const last = [shiftDay(clock.today, 5), ...dates].sort().at(-1) as string;
  const days = calendarDays(first, addTradingDays(last, 1), clock.today);
  const todayIndex = days.indexOf(clock.today);
  const isToday = (day: string) => day === clock.today;
  const column = (dateKey: string) => days.indexOf(dateKey) + 2;
  const monthOf = (day: string) => datePart(day, locale, { month: "short" });

  function dayClass(day: string) {
    return `${isToday(day) ? "today" : ""} ${isTradingDay(day) ? "" : "off"}`;
  }

  return (
    <div className="calendar" style={{ "--days": days.length } as React.CSSProperties}>
      <div aria-hidden="true" className="calendar-row calendar-head">
        <span className="calendar-label" />
        {days.map((day, index) => (
          <span className={`calendar-day ${dayClass(day)}`} key={day} title={isTradingDay(day) ? undefined : copy.closedDay}>
            {isToday(day)
              ? copy.today
              : index === 0 || monthOf(day) !== monthOf(days[index - 1])
                ? monthOf(day)
                : datePart(day, locale, { weekday: "short" })}
            <strong>{Number(day.slice(8))}</strong>
          </span>
        ))}
      </div>
      {trades.map((trade) => {
        const start = column(trade.start);
        const end = column(trade.end);
        const elapsed = Math.min(100, Math.max(0, (100 * (todayIndex + 3 - start)) / (end - start)));
        return (
          <button
            aria-pressed={trade.key === selectedKey}
            className="calendar-row"
            key={trade.key}
            type="button"
            onClick={() => onSelect(trade.key)}
          >
            <span className="calendar-label">
              <strong>{trade.symbol}</strong>
              <SetupLine locale={locale} trade={trade} />
            </span>
            {days.map((day, index) => (
              <span aria-hidden="true" className={`calendar-cell ${dayClass(day)}`} key={day} style={{ gridColumn: index + 2 }} />
            ))}
            <span className={`calendar-bar ${trade.kind === "new" ? "new" : trade.trade.returnPct >= 0 ? "running up" : "running down"}`} style={{ gridColumn: `${start} / ${end}` }}>
              {trade.kind === "running" ? (
                <>
                  <span aria-hidden="true" className="calendar-elapsed" style={{ width: `${elapsed}%` }} />
                  <Return value={trade.trade.returnPct} />
                  <span>{copy.bought(formatPrice(trade.trade.entry))}</span>
                  <span>{copy.now(formatPrice(trade.trade.lastClose))}</span>
                </>
              ) : (
                <>
                  <span>{copy.buyUpTo(formatPrice(trade.card.plan.maxEntry))}</span>
                  <span className="loss">
                    {SWING_COPY[locale].stop} {formatPrice(trade.stop)}
                  </span>
                  <span className="gain">
                    {SWING_COPY[locale].target} {formatPrice(trade.target)}
                  </span>
                </>
              )}
            </span>
            <span className="calendar-sell" style={{ gridColumn: end }}>
              {copy.sell}
              <span className="visually-hidden"> {formatDate(trade.end, locale)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Phones: the same dates as a list, one entry per thing to do. */
function Agenda({ trades, selectedKey, clock, locale, onSelect }: CalendarProps) {
  const copy = UI_COPY[locale];
  const events = trades
    .flatMap((trade) => [
      ...(trade.kind === "new" ? [{ day: trade.start, type: "buy" as const, trade }] : []),
      { day: trade.end, type: "sell" as const, trade },
    ])
    .sort((left, right) => left.day.localeCompare(right.day));
  const days = [...new Set([clock.today, ...events.map((event) => event.day)])].sort();

  return (
    <ol className="agenda">
      {days.map((day) => {
        const dayEvents = events.filter((event) => event.day === day);
        return (
          <li className={day === clock.today ? "today" : undefined} key={day}>
            <div className="agenda-day">
              {day === clock.today ? copy.today : datePart(day, locale, { weekday: "short" })}
              <strong>{Number(day.slice(8))}</strong>
              {datePart(day, locale, { month: "short" })}
            </div>
            <div className="agenda-events">
              {dayEvents.length === 0 ? <p className="muted">{copy.nothingToDo}</p> : null}
              {dayEvents.map(({ type, trade }) => (
                <button
                  aria-pressed={trade.key === selectedKey}
                  className={`agenda-event ${type} ${trade.kind === "new" ? "" : trade.trade.returnPct >= 0 ? "up" : "down"}`}
                  key={`${trade.key}-${type}`}
                  type="button"
                  onClick={() => onSelect(trade.key)}
                >
                  <strong>{type === "buy" ? copy.buyEvent(trade.symbol) : copy.sellEvent(trade.symbol)}</strong>
                  {trade.kind === "new" ? (
                    <span>{type === "buy" ? copy.onlyUpTo(formatPrice(trade.card.plan.maxEntry)) : copy.sellIfBought}</span>
                  ) : (
                    <span>
                      <Return value={trade.trade.returnPct} />, {copy.bought(formatPrice(trade.trade.entry))},{" "}
                      {copy.now(formatPrice(trade.trade.lastClose))}
                    </span>
                  )}
                  {type === "sell" ? <span>{copy.orEarlier(formatPrice(trade.stop), formatPrice(trade.target))}</span> : null}
                  {type === "buy" || trade.kind === "running" ? <SetupLine locale={locale} trade={trade} /> : null}
                </button>
              ))}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function TradeCalendar(props: CalendarProps) {
  const copy = UI_COPY[props.locale];
  return (
    <section aria-label={copy.calendar}>
      <CalendarGrid {...props} />
      <Agenda {...props} />
      {props.trades.some((trade) => trade.kind === "running") ? <p className="muted calendar-note">{copy.followsRules}</p> : null}
    </section>
  );
}
