"use client";

import { useCallback, useEffect, useState } from "react";
import {
  describeCheck,
  formatDate,
  formatDollars,
  formatPercent,
  formatPrice,
  SWING_COPY,
  type Locale,
} from "@/lib/swing/copy";
import { SWING_RECORDS } from "@/lib/swing/records";
import { HOLD_DAYS, SWING_SETUP_IDS } from "@/lib/swing/setups";
import type { OpenSwingTrade, SwingBoardResponse, SwingCard, SwingSetupId, Verdict } from "@/lib/swing/types";

export function VerdictTag({ verdict, locale }: { verdict: Verdict; locale: Locale }) {
  return <span className={`verdict-tag ${verdict}`}>{SWING_COPY[locale].verdicts[verdict]}</span>;
}

function Level({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="stat">
      {label}
      <strong>{value}</strong>
      {note ? <span className="muted">{note}</span> : null}
    </div>
  );
}

function SetupCard({ card, locale }: { card: SwingCard; locale: Locale }) {
  const copy = SWING_COPY[locale];
  const { plan, option } = card;
  const record = SWING_RECORDS[card.setupId];
  const move = (level: number) => copy.shares(formatPercent(100 * (level / plan.signalClose - 1)));

  return (
    <article className="swing-card">
      <header className="toolbar-row">
        <div>
          <h4>
            {card.symbol} <span className="direction-tag call">CALL</span>
          </h4>
          <div className="muted">
            {copy.setups[card.setupId].name}. {copy.signalFrom(formatDate(card.signalDate, locale))}
          </div>
        </div>
        {record ? <VerdictTag verdict={record.verdict} locale={locale} /> : null}
      </header>

      <div className="swing-levels">
        <Level label={copy.buy} value={copy.buyValue(formatPrice(plan.maxEntry))} />
        <Level label={copy.stop} value={formatPrice(plan.stop)} note={move(plan.stop)} />
        <Level label={copy.target} value={formatPrice(plan.target)} note={move(plan.target)} />
        <Level label={copy.sellBy} value={formatDate(card.exitDate, locale)} />
      </div>

      {option ? (
        <div>
          <h5>{copy.optionTitle}</h5>
          <strong>
            {card.symbol} {copy.optionName(formatDate(option.expiration, locale, { weekday: false }), `$${option.strike}`)}
          </strong>
          <div className="swing-levels three swing-greeks">
            <Level label={copy.delta} note={copy.deltaNote} value={`+${formatDollars(option.delta)}`} />
            <Level
              label={copy.theta}
              note={copy.thetaNote(`${((100 * option.thetaPerDay) / option.costPerContract).toFixed(1)}%`)}
              value={`−${formatDollars(option.thetaPerDay)}`}
            />
            <Level
              label={copy.pricing}
              note={copy.pricingNote(option.volatilityRatio.toFixed(1))}
              value={copy.pricingLabels[option.pricing]}
            />
          </div>
          <div>{copy.optionCost(formatPrice(option.mid), formatDollars(option.costPerContract))}</div>
          <div>{copy.optionOutcome(formatDollars(option.profitAtTarget), formatDollars(option.lossAtStop))}</div>
          <div className="muted">{copy.optionBreakeven(formatPrice(option.breakeven))}</div>
        </div>
      ) : null}

      {card.warnings.map((warning) => (
        <p className="warning" key={warning}>
          {copy.warnings[warning]}
        </p>
      ))}

      <div>
        <h5>{copy.why}</h5>
        <ul className="swing-checks">
          {card.checks.map((check) => (
            <li key={check.id}>{describeCheck(check, locale)}</li>
          ))}
        </ul>
        {card.nextEarnings ? <div className="muted">{copy.earnings(formatDate(card.nextEarnings, locale))}</div> : null}
      </div>
    </article>
  );
}

function OpenTrades({ trades, locale }: { trades: OpenSwingTrade[]; locale: Locale }) {
  const copy = SWING_COPY[locale];
  return (
    <div>
      <h3>{copy.openTitle}</h3>
      <p className="muted">{copy.openIntro}</p>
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
            {trades.map((trade) => (
              <tr key={`${trade.symbol}-${trade.setupId}`}>
                <td>
                  <strong>{trade.symbol}</strong>
                </td>
                <td>{copy.setups[trade.setupId].name}</td>
                <td>
                  {formatPrice(trade.entry)}
                  <div className="muted">{formatDate(trade.entryDate, locale)}</div>
                </td>
                <td>
                  {formatPrice(trade.lastClose)}
                  <div className={trade.returnPct >= 0 ? "check-pass" : "check-fail"}>{formatPercent(trade.returnPct)}</div>
                </td>
                <td>{formatPrice(trade.stop)}</td>
                <td>{formatPrice(trade.target)}</td>
                <td>
                  {formatDate(trade.exitDate, locale)}
                  <div className="muted">{copy.dayOf(trade.dayNumber, HOLD_DAYS)}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SetupRecordCard({ setupId, locale }: { setupId: SwingSetupId; locale: Locale }) {
  const copy = SWING_COPY[locale];
  const record = SWING_RECORDS[setupId];
  return (
    <article className="swing-card">
      <header className="toolbar-row">
        <h4>{copy.setups[setupId].name}</h4>
        {record ? <VerdictTag verdict={record.verdict} locale={locale} /> : null}
      </header>
      <div>{copy.setups[setupId].rule}</div>
      {record ? (
        <>
          <div className="swing-levels three">
            <Level
              label={copy.recordEdge}
              value={formatPercent(record.edgePct, 2)}
              note={copy.recordRange(formatPercent(record.edgeLowPct, 2), formatPercent(record.edgeHighPct, 2))}
            />
            <Level label={copy.recordWins} value={`${record.winRatePct.toFixed(0)}%`} />
            <Level label={copy.recordOption} value={formatPercent(record.modelledOptionReturnPct)} />
          </div>
          <div className="muted">
            {copy.record(record.signals.toLocaleString("en-US"), record.from.slice(0, 4), record.to.slice(0, 4))}
          </div>
        </>
      ) : (
        <div className="muted">{copy.noRecord}</div>
      )}
    </article>
  );
}

export function SwingBoard({ locale }: { locale: Locale }) {
  const copy = SWING_COPY[locale];
  const [board, setBoard] = useState<SwingBoardResponse | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/swing");
      if (!response.ok) {
        throw new Error(`Swing request failed with ${response.status}`);
      }
      setBoard((await response.json()) as SwingBoardResponse);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state changes only after the request settles
    void load();
  }, [load]);

  return (
    <section className="panel">
      <div className="panel-inner watchlist-wrap">
        <div>
          <h2>{copy.title}</h2>
          <p className="muted">{copy.intro}</p>
        </div>

        {failed ? (
          <div>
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
          </div>
        ) : null}
        {!board && !failed ? <p className="muted">{copy.loading}</p> : null}

        {board ? (
          <>
            <div>
              <h3>{copy.newSetups}</h3>
              {board.cards.length > 0 ? (
                <div className="swing-grid">
                  {board.cards.map((card) => (
                    <SetupCard card={card} key={`${card.symbol}-${card.setupId}`} locale={locale} />
                  ))}
                </div>
              ) : (
                <p>{copy.none(formatDate(board.asOf, locale), board.symbolsScanned)}</p>
              )}
              {board.failedSymbols.length > 0 ? <p className="error">{copy.failed(board.failedSymbols.join(", "))}</p> : null}
            </div>
            {board.openTrades.length > 0 ? <OpenTrades locale={locale} trades={board.openTrades} /> : null}
          </>
        ) : null}

        <div>
          <h3>{copy.recordsTitle}</h3>
          <p className="muted">{copy.recordsIntro}</p>
          <div className="swing-grid">
            {SWING_SETUP_IDS.map((setupId) => (
              <SetupRecordCard key={setupId} locale={locale} setupId={setupId} />
            ))}
          </div>
        </div>

        <p className="disclaimer">{copy.disclaimer}</p>
      </div>
    </section>
  );
}
