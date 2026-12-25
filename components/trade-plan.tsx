"use client";

import { forwardRef, type ReactNode } from "react";
import { PlanChart } from "@/components/plan-chart";
import { Return } from "@/components/trade-calendar";
import { DirectionTag, recordSentence, VerdictTag } from "@/components/track-record";
import { useRequest } from "@/components/use-request";
import { OPTION_STUDY_COPY } from "@/lib/option-study/copy";
import { describeCheck, formatDate, formatDollars, formatPercent, formatPrice, SWING_COPY, type Locale } from "@/lib/swing/copy";
import { SWING_RECORDS } from "@/lib/swing/records";
import { HOLD_DAYS } from "@/lib/swing/setups";
import type { CalendarTrade } from "@/lib/swing/today";
import type { OptionIdea, SwingCard } from "@/lib/swing/types";
import type { AnalysisResponse } from "@/lib/types";
import { UI_COPY } from "@/lib/ui-copy";

function Fact({ label, value, note, tone }: { label: string; value: ReactNode; note?: string; tone?: "gain" | "loss" }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {tone ? <span className={tone}>{value}</span> : value}
        {note ? <small>{note}</small> : null}
      </dd>
    </div>
  );
}

function OptionPlan({ symbol, option, locale }: { symbol: string; option: OptionIdea; locale: Locale }) {
  const copy = SWING_COPY[locale];
  return (
    <section>
      <h3>
        {symbol} {copy.optionName(formatDate(option.expiration, locale, { weekday: false }), `$${option.strike}`)}
      </h3>
      <p>{copy.optionCost(formatPrice(option.mid), formatDollars(option.costPerContract))}</p>
      {/* A word joiner keeps the minus sign on the same line as its amount. */}
      <p>{copy.optionOutcome(formatDollars(option.profitAtTarget), formatDollars(option.lossAtStop)).replaceAll("−", "−\u2060")}</p>
      <p>{copy.optionBreakeven(formatPrice(option.breakeven))}</p>
      <dl className="facts">
        <Fact label={copy.delta} note={copy.deltaNote} value={`+${formatDollars(option.delta)}`} />
        <Fact
          label={copy.theta}
          note={copy.thetaNote(`${((100 * option.thetaPerDay) / option.costPerContract).toFixed(1)}%`)}
          value={`−${formatDollars(option.thetaPerDay)}`}
        />
        <Fact
          label={copy.pricing}
          note={copy.pricingNote(option.volatilityRatio.toFixed(1))}
          value={copy.pricingLabels[option.pricing]}
        />
      </dl>
      <p>
        <a href="#records/options">{OPTION_STUDY_COPY[locale].untested}</a>
      </p>
    </section>
  );
}

function WhyTriggered({ card, locale }: { card: SwingCard; locale: Locale }) {
  const copy = SWING_COPY[locale];
  return (
    <section>
      <h3>{copy.why}</h3>
      <ul className="rules">
        {card.checks.map((check) => (
          <li className="met" key={check.id}>
            {describeCheck(check, locale)}
          </li>
        ))}
      </ul>
      {card.nextEarnings ? <p className="muted">{copy.earnings(formatDate(card.nextEarnings, locale))}</p> : null}
    </section>
  );
}

/** Everything about one trade: how far to trust it, the levels, the chart and the option. */
export const TradePlan = forwardRef<HTMLHeadingElement, { trade: CalendarTrade; locale: Locale }>(function TradePlan({ trade, locale }, ref) {
  const copy = UI_COPY[locale];
  const swing = SWING_COPY[locale];
  const record = SWING_RECORDS[trade.setupId];
  const chart = useRequest<AnalysisResponse>(`/api/analyze?ticker=${encodeURIComponent(trade.symbol)}`);
  const move = (level: number, from: number) => swing.shares(formatPercent(100 * (level / from - 1)));

  return (
    <section className="panel">
      <div className="panel-inner plan">
        <div className="plan-main">
          <h2 ref={ref} tabIndex={-1}>
            {trade.kind === "new" ? copy.plan(trade.symbol) : copy.runningDay(trade.symbol, trade.trade.dayNumber, HOLD_DAYS)}
            <DirectionTag direction="call" />
          </h2>
          {chart.data ? (
            <PlanChart candles={chart.data.candles.daily} locale={locale} trade={trade} />
          ) : chart.loading ? (
            <div aria-hidden="true" className="skeleton chart-skeleton" />
          ) : (
            <div className="chart-skeleton empty">
              <p className="error">{copy.chartError}</p>
              <button className="ghost-button" type="button" onClick={() => chart.reload()}>
                {copy.retry}
              </button>
            </div>
          )}
          <p>
            <a href={`#hourly/${trade.symbol}`}>{copy.hourlyLink(trade.symbol)}</a>
          </p>
        </div>

        <div className="plan-side">
          {record ? (
            <div>
              <VerdictTag locale={locale} verdict={record.verdict} />
              <p className="muted">
                {swing.setups[trade.setupId].name}. {recordSentence(record, locale)}
              </p>
            </div>
          ) : null}
          {trade.kind === "new" ? (
            <>
              {trade.missed ? <p className="warning">{copy.missedBuy(formatDate(trade.start, locale))}</p> : null}
              <dl className="facts two">
                <Fact label={copy.buyOn(formatDate(trade.start, locale))} note={copy.skipAbove} value={swing.buyValue(formatPrice(trade.card.plan.maxEntry))} />
                <Fact label={swing.sellBy} value={formatDate(trade.end, locale)} />
                <Fact label={swing.stop} note={move(trade.stop, trade.card.plan.signalClose)} tone="loss" value={formatPrice(trade.stop)} />
                <Fact label={swing.target} note={move(trade.target, trade.card.plan.signalClose)} tone="gain" value={formatPrice(trade.target)} />
              </dl>
              {trade.card.warnings.map((warning) => (
                <p className="warning" key={warning}>
                  {swing.warnings[warning]}
                </p>
              ))}
            </>
          ) : (
            <dl className="facts two">
              <Fact label={swing.sellBy} value={formatDate(trade.end, locale)} />
              <Fact label={copy.returnSoFar} value={<Return value={trade.trade.returnPct} />} />
              <Fact label={swing.stop} tone="loss" value={formatPrice(trade.stop)} />
              <Fact label={swing.target} tone="gain" value={formatPrice(trade.target)} />
              <Fact label={copy.boughtAt} note={formatDate(trade.start, locale)} value={formatPrice(trade.trade.entry)} />
              <Fact label={copy.lastClose} value={formatPrice(trade.trade.lastClose)} />
            </dl>
          )}
        </div>

        {trade.kind === "new" ? (
          <div className="plan-extra">
            {trade.card.option ? <OptionPlan locale={locale} option={trade.card.option} symbol={trade.symbol} /> : null}
            <WhyTriggered card={trade.card} locale={locale} />
          </div>
        ) : null}
      </div>
    </section>
  );
});
