"use client";

import { useState, type FormEvent } from "react";
import { StrategyChart } from "@/components/strategy-chart";
import { Return } from "@/components/trade-calendar";
import { DirectionTag, VerdictTag } from "@/components/track-record";
import { useRequest, type Request } from "@/components/use-request";
import { translateDynamic } from "@/lib/hourly-text";
import { getNewYorkDateKey, hourlyBarCloseMinutes } from "@/lib/indicators";
import { formatDate, formatPercent, formatPrice, SWING_COPY, type Locale } from "@/lib/swing/copy";
import { HOURLY_RECORDS } from "@/lib/swing/records";
import type { ThemeMode } from "@/lib/theme";
import type { AnalysisResponse, StrategyEvaluation, StrategyId, WatchlistQuoteRow, WatchlistResponse } from "@/lib/types";
import { STRATEGY_NAMES, UI_COPY } from "@/lib/ui-copy";

/** A full match first, otherwise the strategy with the most rules met. */
function pickStrategy(analysis: AnalysisResponse): StrategyEvaluation | null {
  return analysis.matchedStrategy ?? [...analysis.strategies].sort((left, right) => right.score - left.score)[0] ?? null;
}

function hasStrategy(row: WatchlistQuoteRow): row is WatchlistQuoteRow & { bestStrategyId: StrategyId } {
  return row.bestStrategyId !== undefined;
}

/** Stocks closest to a full match first. */
export function rankRows(watchlist: WatchlistResponse) {
  return watchlist.quotes
    .filter(hasStrategy)
    .sort((left, right) => Number(right.matched) - Number(left.matched) || (right.score ?? 0) - (left.score ?? 0));
}

function rulesText(row: Pick<WatchlistQuoteRow, "rulesMet" | "rulesTotal" | "score">, locale: Locale): string {
  const copy = UI_COPY[locale];
  return row.rulesMet !== undefined && row.rulesTotal !== undefined
    ? copy.rules(row.rulesMet, row.rulesTotal)
    : copy.rulesPercent(`${((row.score ?? 0) * 100).toFixed(0)}%`);
}

function StockRow({ row, selected, locale, showPrice }: { row: WatchlistQuoteRow & { bestStrategyId: StrategyId }; selected: boolean; locale: Locale; showPrice: boolean }) {
  const record = HOURLY_RECORDS[row.bestStrategyId];
  return (
    <li>
      <a aria-current={selected ? "true" : undefined} className="stock-row" href={`#hourly/${row.symbol}`}>
        <span>
          <strong>{row.symbol}</strong>
          {showPrice && row.regularMarketPrice !== null ? (
            <span className="stock-price">
              {" "}
              {formatPrice(row.regularMarketPrice)}
              {row.regularMarketChangePercent !== null ? (
                <>
                  {" "}
                  <Return value={row.regularMarketChangePercent} />
                </>
              ) : null}
            </span>
          ) : null}
        </span>
        <span className="stock-rules">{rulesText(row, locale)}</span>
        <span className="stock-strategy">
          <span>
            {STRATEGY_NAMES[locale][row.bestStrategyId]}
            {row.bestStrategyDirection ? <DirectionTag direction={row.bestStrategyDirection} /> : null}
          </span>
          {record ? <span className="stock-verdict">{SWING_COPY[locale].verdicts[record.verdict]}</span> : null}
        </span>
      </a>
    </li>
  );
}

/** The calendar page's short list: every full match, or the three closest stocks. */
export function HourlySummary({ request, locale }: { request: Request<WatchlistResponse>; locale: Locale }) {
  const copy = UI_COPY[locale];
  if (!request.data) {
    return request.loading ? (
      <div aria-hidden="true" className="skeleton list-skeleton" />
    ) : (
      <div>
        <p className="error">{copy.hourlyError}</p>
        <button className="ghost-button" type="button" onClick={() => request.reload()}>
          {copy.retry}
        </button>
      </div>
    );
  }
  const rows = rankRows(request.data);
  const matches = rows.filter((row) => row.matched).length;
  return (
    <>
      <ul className="stock-list">
        {rows.slice(0, Math.max(3, matches)).map((row) => (
          <StockRow key={row.symbol} locale={locale} row={row} selected={false} showPrice={false} />
        ))}
      </ul>
      <p>
        <a href="#hourly">{copy.allStocks(request.data.quotes.length)}</a>
      </p>
    </>
  );
}

function StockList({ watchlist, selected, locale }: { watchlist: WatchlistResponse; selected: string | null; locale: Locale }) {
  const copy = UI_COPY[locale];
  const rows = rankRows(watchlist);
  const groups = [
    { title: copy.groupMet, rows: rows.filter((row) => row.matched) },
    { title: copy.groupNotMet, rows: rows.filter((row) => !row.matched) },
  ];
  const failed = watchlist.quotes.filter((row) => !hasStrategy(row));
  return (
    <>
      {groups.map((group) =>
        group.rows.length > 0 ? (
          <section key={group.title}>
            <h2>{group.title}</h2>
            <ul className="stock-list">
              {group.rows.map((row) => (
                <StockRow key={row.symbol} locale={locale} row={row} selected={row.symbol === selected} showPrice />
              ))}
            </ul>
          </section>
        ) : null,
      )}
      {failed.length > 0 ? (
        <section>
          <h2>{copy.groupFailed}</h2>
          <p className="error">{failed.map((row) => row.symbol).join(", ")}</p>
        </section>
      ) : null}
    </>
  );
}

function TickerForm({ locale }: { locale: Locale }) {
  const copy = UI_COPY[locale];
  const [ticker, setTicker] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (ticker.trim()) {
      window.location.hash = `hourly/${encodeURIComponent(ticker.trim())}`;
      setTicker("");
    }
  }

  return (
    <form className="ticker-form" onSubmit={submit}>
      <input
        aria-label={copy.tickerLabel}
        autoCapitalize="characters"
        autoComplete="off"
        maxLength={10}
        placeholder={copy.tickerPlaceholder}
        spellCheck={false}
        value={ticker}
        onChange={(event) => setTicker(event.target.value.toUpperCase())}
      />
      <button className="primary-button" type="submit">
        {copy.analyze}
      </button>
    </form>
  );
}

function closedHourLabel(asOf: string, locale: Locale): string {
  const minutes = hourlyBarCloseMinutes(asOf);
  const hour = Math.floor(minutes / 60);
  const time = `${hour > 12 ? hour - 12 : hour}:${String(minutes % 60).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
  const date = formatDate(getNewYorkDateKey(asOf), locale);
  return locale === "es" ? `el ${date} a las ${time}` : `at ${time} on ${date}`;
}

function StrategyList({ strategies, active, locale, onSelect }: { strategies: StrategyEvaluation[]; active: StrategyId; locale: Locale; onSelect: (id: StrategyId) => void }) {
  return (
    <div className="strategy-list">
      {[...strategies]
        .sort((left, right) => Number(right.matched) - Number(left.matched) || right.score - left.score)
        .map((strategy) => {
          const record = HOURLY_RECORDS[strategy.strategyId];
          const met = strategy.reasonsPassed.length;
          const total = met + strategy.reasonsFailed.length;
          return (
            <button
              aria-pressed={strategy.strategyId === active}
              key={strategy.strategyId}
              type="button"
              onClick={() => onSelect(strategy.strategyId)}
            >
              <span>
                {STRATEGY_NAMES[locale][strategy.strategyId]}<DirectionTag direction={strategy.direction} />
              </span>
              <strong>{UI_COPY[locale].rules(met, total)}</strong>
              {record ? <small>{SWING_COPY[locale].verdicts[record.verdict]}</small> : null}
            </button>
          );
        })}
    </div>
  );
}

function StockDetail({ analysis, quote, locale, theme }: { analysis: AnalysisResponse; quote?: WatchlistQuoteRow; locale: Locale; theme: ThemeMode }) {
  const copy = UI_COPY[locale];
  const swing = SWING_COPY[locale];
  const [chosen, setChosen] = useState<StrategyId | null>(null);
  const strategy = analysis.strategies.find((candidate) => candidate.strategyId === chosen) ?? pickStrategy(analysis);
  const { indicators } = analysis;
  const record = strategy ? HOURLY_RECORDS[strategy.strategyId] : null;
  const signals = strategy ? [...strategy.reasonsPassed, ...strategy.reasonsFailed] : [];
  const warnings = [...new Set([...analysis.warnings, ...(strategy?.warnings ?? [])])];
  const annotations = (strategy?.annotations ?? analysis.annotations).map((annotation) => ({
    ...annotation,
    label: translateDynamic(annotation.label, locale),
  }));
  const guideName = strategy ? STRATEGY_NAMES.es[strategy.strategyId] : null;
  const volume = (value: number) => Math.round(value).toLocaleString("en-US");

  return (
    <article className="panel">
      <div className="panel-inner stock">
        <header>
          <div className="toolbar-row">
            <h2 className="stock-symbol">
              {analysis.symbol} {quote ? <small>{quote.displayName}</small> : null}
            </h2>
            <p className="stock-now">
              <strong>{formatPrice(indicators.currentPrice)}</strong>{" "}
              {quote && quote.regularMarketChangePercent !== null ? <Return value={quote.regularMarketChangePercent} /> : null}
            </p>
          </div>
          <p className="muted">
            {copy.usesClosedHour(
              closedHourLabel(analysis.asOf, locale),
              formatPrice(indicators.latestClose),
              formatPrice(indicators.currentPrice),
              formatPercent(100 * (indicators.currentPrice / indicators.latestClose - 1)),
            )}
          </p>
        </header>

        {warnings.map((warning) => (
          <p className="warning" key={warning}>
            {translateDynamic(warning, locale)}
          </p>
        ))}

        {strategy ? (
          <section className="strategy-head">
            <h3>
              {STRATEGY_NAMES[locale][strategy.strategyId]}<DirectionTag direction={strategy.direction} />
            </h3>
            {locale === "en" && guideName ? <p className="muted">{copy.guideName(guideName)}</p> : null}
            <p>{translateDynamic(strategy.summary, locale)}</p>
            {record ? (
              <div className="trust">
                <VerdictTag locale={locale} verdict={record.verdict} />
                <p>
                  {swing.hourlyRecord(
                    record.signals.toLocaleString("en-US"),
                    formatPercent(record.edgePct, 2),
                    formatPercent(record.edgeLowPct, 2),
                    formatPercent(record.edgeHighPct, 2),
                  )}
                </p>
              </div>
            ) : null}
          </section>
        ) : null}

        <StrategyChart annotations={annotations} candles={analysis.candles.hourly} label={copy.chartHourly(analysis.symbol)} locale={locale} theme={theme} />

        <div className="stock-columns">
          {strategy ? (
            <section>
              <h3>{copy.checklist}</h3>
              <ul className="rules">
                {signals.map((signal) => (
                  <li className={signal.passed ? "met" : "unmet"} key={`${signal.label}-${signal.detail}`}>
                    <span className="visually-hidden">{signal.passed ? copy.passed : copy.failed}: </span>
                    <strong>{translateDynamic(signal.label, locale)}</strong>
                    <span className="muted">{translateDynamic(signal.detail, locale)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section>
            <h3>{copy.strategies}</h3>
            {strategy ? <StrategyList active={strategy.strategyId} locale={locale} strategies={analysis.strategies} onSelect={setChosen} /> : null}
          </section>
        </div>

        <dl className="facts">
          <div>
            <dt>{copy.ma40}</dt>
            <dd>{indicators.ma40 === null ? "–" : formatPrice(indicators.ma40)}</dd>
          </div>
          <div>
            <dt>{copy.dailySupport}</dt>
            <dd>{indicators.dailySupport === null ? "–" : formatPrice(indicators.dailySupport)}</dd>
          </div>
          <div>
            <dt>{copy.avgVolume}</dt>
            <dd>{volume(indicators.averageHourlyVolume)}</dd>
          </div>
          {quote && quote.regularMarketVolume !== null ? (
            <div>
              <dt>{copy.dayVolume}</dt>
              <dd>{volume(quote.regularMarketVolume)}</dd>
            </div>
          ) : null}
        </dl>
      </div>
    </article>
  );
}

export function HourlyView({ request, ticker, locale, theme }: { request: Request<WatchlistResponse>; ticker: string | null; locale: Locale; theme: ThemeMode }) {
  const copy = UI_COPY[locale];
  const watchlist = request.data;
  // Wide screens show the best stock right away; phones show the list first.
  const symbol = ticker ?? (watchlist ? (rankRows(watchlist)[0]?.symbol ?? null) : null);
  const analysis = useRequest<AnalysisResponse>(symbol ? `/api/analyze?ticker=${encodeURIComponent(symbol)}` : null);
  const matches = watchlist?.quotes.filter((row) => row.matched).length ?? 0;
  const time = watchlist
    ? new Date(watchlist.generatedAt).toLocaleTimeString(locale === "es" ? "es" : "en-US", { hour: "numeric", minute: "2-digit" })
    : null;

  return (
    <>
      <div className="answer">
        <h1>
          {watchlist
            ? matches > 0
              ? copy.fullMatches(matches, watchlist.quotes.length)
              : copy.noFullMatch(watchlist.quotes.length)
            : request.loading
              ? copy.hourlyLoading
              : copy.hourlyError}
        </h1>
        <div className="answer-tools">
          {time ? <span className="muted">{copy.updated(time)}</span> : null}
          <button className="ghost-button" disabled={request.loading} type="button" onClick={() => request.reload(watchlist ? "?refresh=1" : "")}>
            {request.loading ? copy.refreshing : watchlist ? copy.refresh : copy.retry}
          </button>
          {request.error ? <p className="error" role="alert">{translateDynamic(request.error, locale)}</p> : null}
        </div>
      </div>
      <div className={ticker ? "hourly has-ticker" : "hourly"}>
        <div className="hourly-list">
          <TickerForm locale={locale} />
          {watchlist ? (
            <div className="stock-scroller">
              <StockList locale={locale} selected={symbol} watchlist={watchlist} />
            </div>
          ) : request.loading ? (
            <div aria-hidden="true" className="skeleton list-skeleton tall" />
          ) : null}
        </div>
        <div className="hourly-detail">
          <a className="back-link" href="#hourly">
            ← {copy.back}
          </a>
          {analysis.data ? (
            <StockDetail
              key={analysis.data.symbol}
              analysis={analysis.data}
              locale={locale}
              quote={watchlist?.quotes.find((row) => row.symbol === analysis.data?.symbol)}
              theme={theme}
            />
          ) : symbol && analysis.loading ? (
            <div className="panel" role="status">
              <div className="panel-inner">
                <h2>{copy.loadingSymbol(symbol)}</h2>
                <div aria-hidden="true" className="skeleton chart-skeleton" />
              </div>
            </div>
          ) : symbol ? (
            <div className="panel" role="alert">
              <div className="panel-inner">
                <h2>{copy.symbolError(symbol)}</h2>
                {analysis.error ? <p>{translateDynamic(analysis.error, locale)}</p> : null}
                <button className="ghost-button" type="button" onClick={() => analysis.reload()}>
                  {copy.retry}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
      <p className="disclaimer">{copy.hourlyNote}</p>
    </>
  );
}
