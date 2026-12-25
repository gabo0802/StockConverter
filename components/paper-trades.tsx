"use client";

import { useCallback, useEffect, useState } from "react";
import { VerdictTag } from "@/components/track-record";
import { Return } from "@/components/trade-calendar";
import { PAPER_COPY } from "@/lib/paper-trades/copy";
import type { LoggedTrade, OptionQuote, PaperLogResponse } from "@/lib/paper-trades/types";
import { describeCheck, formatDate, formatPercent, formatPrice, SWING_COPY, type Locale } from "@/lib/swing/copy";
import { SWING_RECORDS } from "@/lib/swing/records";
import { HOLD_DAYS, SWING_SETUP_IDS } from "@/lib/swing/setups";
import type { SwingSetupId } from "@/lib/swing/types";

const ROWS_SHOWN = 10;

type ReadyLog = Extract<PaperLogResponse, { state: "ready" }>;

function OptionCell({ trade, locale }: { trade: LoggedTrade; locale: Locale }) {
  const copy = PAPER_COPY[locale];
  const { option, optionQuotes } = trade;
  if (!option) {
    return <span className="muted">{copy.optionNone}</span>;
  }
  const last = trade.status === "finished" ? optionQuotes.exit : optionQuotes.latest;
  const quotes = [optionQuotes.signal, last].filter(
    (quote, index, all): quote is OptionQuote =>
      quote !== null && all.findIndex((other) => other?.sessionDate === quote.sessionDate) === index,
  );
  return (
    <>
      {SWING_COPY[locale].optionName(formatDate(option.expiration, locale, { weekday: false }), `$${option.strike}`)}
      {quotes.map((quote) => (
        <div className="muted" key={quote.sessionDate}>
          {copy.optionQuote(formatDate(quote.sessionDate, locale, { weekday: false }), formatPrice(quote.bid), formatPrice(quote.ask))}
        </div>
      ))}
      {trade.status === "finished" ? (
        trade.optionReturnPct === null ? (
          <div>{copy.optionNoResult}</div>
        ) : (
          <div className={trade.optionReturnPct >= 0 ? "gain" : "loss"}>{copy.optionResult(formatPercent(trade.optionReturnPct))}</div>
        )
      ) : null}
    </>
  );
}

function ResultCell({ trade, locale }: { trade: LoggedTrade; locale: Locale }) {
  const copy = PAPER_COPY[locale];
  if (trade.returnPct === null) {
    return (
      <>
        {copy.statuses[trade.status]}
        {trade.reason ? <div className="muted">{copy.reasons[trade.reason]}</div> : null}
      </>
    );
  }
  if (trade.status === "open") {
    return (
      <>
        <Return value={trade.returnPct} /> {copy.soFar}
        <div className="muted">{copy.dayOf(trade.daysHeld, HOLD_DAYS)}</div>
      </>
    );
  }
  return (
    <>
      <Return value={trade.returnPct} />
      {trade.reason && trade.exitPrice !== null && trade.closedOn ? (
        <div className="muted">
          {copy.reasons[trade.reason]}: {formatPrice(trade.exitPrice)}, {formatDate(trade.closedOn, locale, { weekday: false })}
        </div>
      ) : null}
    </>
  );
}

function TradeRow({ trade, locale, rulesVersion }: { trade: LoggedTrade; locale: Locale; rulesVersion: string }) {
  const copy = PAPER_COPY[locale];
  const swing = SWING_COPY[locale];
  const { plan } = trade;
  const notes = [
    trade.rulesVersion !== rulesVersion ? copy.oldRules(trade.rulesVersion) : null,
    trade.recordedLate ? copy.late : null,
    !trade.recordedLate && !trade.earningsKnown ? copy.earningsUnknown : null,
    trade.missingDay ? copy.missingDay(formatDate(trade.missingDay, locale)) : null,
    trade.priceFactor !== 1 ? copy.split : null,
  ].filter((note) => note !== null);
  const warnings = trade.warnings.filter((warning) => warning !== "no_option_quote");

  return (
    <tr>
      <td>
        <strong>{trade.symbol}</strong> {swing.setups[trade.setupId].name}
        <div className="muted">{copy.signalOn(formatDate(trade.signalDate, locale))}</div>
        <details>
          <summary>{copy.why}</summary>
          <ul className="swing-checks">
            {trade.checks.map((check) => (
              <li key={check.id}>{describeCheck(check, locale)}</li>
            ))}
            {warnings.map((warning) => (
              <li key={warning}>{swing.warnings[warning]}</li>
            ))}
          </ul>
        </details>
        {notes.map((note) => (
          <p className="warning" key={note}>
            {note}
          </p>
        ))}
      </td>
      <td data-label={copy.columns.result}>
        <ResultCell locale={locale} trade={trade} />
      </td>
      <td data-label={copy.columns.holding}>
        {trade.status !== "finished" ? (
          "–"
        ) : trade.holdPct !== null ? (
          formatPercent(trade.holdPct)
        ) : (
          <span className="muted">{copy.holdingPending}</span>
        )}
      </td>
      <td data-label={copy.columns.bought}>
        {trade.entry !== null && trade.entryDate && trade.status !== "skipped" ? (
          <>
            {formatPrice(trade.entry)}
            <div className="muted">{formatDate(trade.entryDate, locale)}</div>
          </>
        ) : (
          "–"
        )}
      </td>
      <td data-label={copy.columns.plan}>
        {copy.planValue(formatPrice(plan.maxEntry), formatPrice(plan.stop), formatPrice(plan.target))}
        <div className="muted">{copy.sellBy(formatDate(trade.exitDate, locale))}</div>
      </td>
      <td data-label={copy.columns.option}>
        <OptionCell locale={locale} trade={trade} />
      </td>
    </tr>
  );
}

function TradeTable({
  title,
  trades,
  locale,
  rulesVersion,
}: {
  title: string;
  trades: LoggedTrade[];
  locale: Locale;
  rulesVersion: string;
}) {
  const copy = PAPER_COPY[locale];
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? trades : trades.slice(0, ROWS_SHOWN);
  return (
    <section className="panel">
      <div className="panel-inner">
        <h2>{title}</h2>
        {trades.length === 0 ? <p className="muted">{copy.noneYet}</p> : null}
        {trades.length > 0 ? (
          <div className="watchlist-table-wrap">
            <table className="watchlist-table">
              <thead>
                <tr>
                  {Object.entries(copy.columns).map(([key, label]) => (
                    <th key={key}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((trade) => (
                  <TradeRow key={trade.id} locale={locale} rulesVersion={rulesVersion} trade={trade} />
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {rows.length < trades.length ? (
          <button className="ghost-button" type="button" onClick={() => setShowAll(true)}>
            {copy.showAll(trades.length)}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="stat">
      {label}
      <strong>{value}</strong>
      {note ? <span className="muted">{note}</span> : null}
    </div>
  );
}

function SetupSummary({ setupId, log, locale }: { setupId: SwingSetupId; log: ReadyLog; locale: Locale }) {
  const copy = PAPER_COPY[locale];
  const swing = SWING_COPY[locale];
  const backtest = SWING_RECORDS[setupId];
  const progress = log.setups[setupId];
  const { result } = progress;
  const range = (record: { edgeLowPct: number; edgeHighPct: number }) =>
    copy.range(formatPercent(record.edgeLowPct, 2), formatPercent(record.edgeHighPct, 2));

  return (
    <article className="swing-card">
      <header className="toolbar-row">
        <h3>{swing.setups[setupId].name}</h3>
        {result ? (
          <VerdictTag locale={locale} verdict={result.record.verdict} />
        ) : (
          <span className="verdict-tag too_few">{copy.tooEarly}</span>
        )}
      </header>
      {result ? null : (
        <div>
          {copy.progress(
            Math.min(progress.finished, log.needed.trades),
            log.needed.trades,
            Math.min(log.sessions, log.needed.sessions),
            log.needed.sessions,
          )}
        </div>
      )}
      <div className="swing-levels three">
        {result ? (
          <Stat
            label={`${copy.live}: ${swing.recordEdge.toLowerCase()}`}
            note={`${range(result.record)}, ${copy.trades(String(result.record.signals))}`}
            value={formatPercent(result.record.edgePct, 2)}
          />
        ) : null}
        {backtest ? (
          <Stat
            label={`${copy.backtest}: ${swing.recordEdge.toLowerCase()}`}
            note={`${range(backtest)}, ${copy.trades(backtest.signals.toLocaleString("en-US"))}`}
            value={formatPercent(backtest.edgePct, 2)}
          />
        ) : null}
        {result && result.optionReturnPct !== null ? (
          <Stat label={copy.liveOption} note={copy.liveOptionNote(result.optionTrades)} value={formatPercent(result.optionReturnPct)} />
        ) : null}
        {result && backtest ? <Stat label={copy.backtestOption} value={formatPercent(backtest.modelledOptionReturnPct)} /> : null}
      </div>
      {result && backtest ? (
        <div>
          {backtest.edgePct >= result.record.edgeLowPct && backtest.edgePct <= result.record.edgeHighPct ? copy.agrees : copy.disagrees}
        </div>
      ) : null}
      {progress.skipped > 0 ? <div className="muted">{copy.skipped(progress.skipped)}</div> : null}
    </article>
  );
}

function Log({ log, locale }: { log: ReadyLog; locale: Locale }) {
  const copy = PAPER_COPY[locale];
  if (!log.startedOn || !log.lastSession) {
    return <p>{copy.noRuns}</p>;
  }
  const newestFirst = [...log.trades].reverse();
  const isLive = (trade: LoggedTrade) => trade.status === "waiting" || trade.status === "open";
  return (
    <>
      <div className="answer">
        <p className="muted">{copy.since(formatDate(log.startedOn, locale), formatDate(log.lastSession, locale), log.sessions)}</p>
        {log.behind ? <p className="warning">{copy.behind}</p> : null}
        {log.incompleteDays.map((day) => (
          <p className="warning" key={day.date}>
            {day.wholeDay
              ? copy.wholeDayMissed(formatDate(day.date, locale))
              : copy.symbolsMissed(formatDate(day.date, locale), day.symbols.join(", "))}
          </p>
        ))}
      </div>
      <section className="panel">
        <div className="panel-inner">
          <h2>{copy.summaryTitle}</h2>
          <p className="muted">{copy.summaryIntro}</p>
          <div className="swing-grid">
            {SWING_SETUP_IDS.map((setupId) => (
              <SetupSummary key={setupId} locale={locale} log={log} setupId={setupId} />
            ))}
          </div>
        </div>
      </section>
      {log.trades.length === 0 ? (
        <p>{copy.noTrades}</p>
      ) : (
        <>
          <TradeTable locale={locale} rulesVersion={log.rulesVersion} title={copy.liveTitle} trades={newestFirst.filter(isLive)} />
          <TradeTable
            locale={locale}
            rulesVersion={log.rulesVersion}
            title={copy.endedTitle}
            trades={newestFirst.filter((trade) => !isLive(trade))}
          />
        </>
      )}
      <p className="disclaimer">{copy.notes}</p>
    </>
  );
}

export function PaperTrades({ locale }: { locale: Locale }) {
  const copy = PAPER_COPY[locale];
  const [log, setLog] = useState<PaperLogResponse | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/paper-trades");
      if (!response.ok) {
        throw new Error(`Paper-trade request failed with ${response.status}`);
      }
      setLog((await response.json()) as PaperLogResponse);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state changes only after the request settles
    void load();
  }, [load]);

  return (
    <>
      <div className="answer">
        <h1>{copy.title}</h1>
        <p className="muted">{copy.intro}</p>
        {failed ? (
          <>
            <p className="error">{copy.loadError}</p>
            <button
              className="ghost-button"
              type="button"
              onClick={() => {
                setFailed(false);
                void load();
              }}
            >
              {copy.retry}
            </button>
          </>
        ) : null}
        {!log && !failed ? <p className="muted">{copy.loading}</p> : null}
        {log?.state === "not_set_up" ? <p>{copy.notSetUp}</p> : null}
      </div>
      {log?.state === "ready" ? <Log locale={locale} log={log} /> : null}
    </>
  );
}
