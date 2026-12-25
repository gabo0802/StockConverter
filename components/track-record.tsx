import { formatPercent, SWING_COPY, type Locale } from "@/lib/swing/copy";
import { HOURLY_RECORDS, SWING_RECORDS } from "@/lib/swing/records";
import { SWING_SETUP_IDS } from "@/lib/swing/setups";
import type { SetupRecord, SwingSetupId, Verdict } from "@/lib/swing/types";
import type { StrategyDirection, StrategyId } from "@/lib/types";
import { STRATEGY_DIRECTIONS } from "@/lib/constants";
import { STRATEGY_NAMES, UI_COPY } from "@/lib/ui-copy";

const STRATEGY_IDS = Object.keys(STRATEGY_DIRECTIONS) as StrategyId[];

export function VerdictTag({ verdict, locale }: { verdict: Verdict; locale: Locale }) {
  return <span className={`verdict-tag ${verdict}`}>{SWING_COPY[locale].verdicts[verdict]}</span>;
}

export function DirectionTag({ direction }: { direction: StrategyDirection }) {
  // The no-break space widens the gap without indenting the tag when it wraps.
  return (
    <>
      {"\u00a0 "}
      <span className={`direction-tag ${direction}`}>{direction === "call" ? "CALL" : "PUT"}</span>
    </>
  );
}

/** One plain sentence saying how far to trust a setup. */
export function recordSentence(record: SetupRecord, locale: Locale): string {
  const count = record.signals.toLocaleString("en-US");
  const edge = formatPercent(record.edgePct, 2);
  const copy = UI_COPY[locale].record;
  return record.verdict === "unproven" || record.verdict === "too_few"
    ? copy[record.verdict](count)
    : copy[record.verdict](edge, count);
}

/** The likely result against just holding. A bar that touches the middle line proves nothing. */
function EdgeBar({ record, limit }: { record: SetupRecord; limit: number }) {
  const at = (value: number) => `${Math.min(100, Math.max(0, 50 + (50 * value) / limit))}%`;
  return (
    <div aria-hidden="true" className="edge-track">
      <span className="edge-zero" />
      <span className="edge-range" style={{ left: at(record.edgeLowPct), right: `calc(100% - ${at(record.edgeHighPct)})` }} />
      <span className="edge-dot" style={{ left: at(record.edgePct) }} />
    </div>
  );
}

function EdgeEnds({ locale }: { locale: Locale }) {
  return (
    <div aria-hidden="true" className="edge-ends">
      <span>← {UI_COPY[locale].worse}</span>
      <span>{UI_COPY[locale].better} →</span>
    </div>
  );
}

function limitFor(records: Array<SetupRecord | null>): number {
  return 1.1 * Math.max(1, ...records.flatMap((record) => (record ? [Math.abs(record.edgeLowPct), Math.abs(record.edgeHighPct)] : [])));
}

const SWING_LIMIT = limitFor(Object.values(SWING_RECORDS));
const HOURLY_LIMIT = limitFor(Object.values(HOURLY_RECORDS));

function rangeText(record: SetupRecord, locale: Locale): string {
  return SWING_COPY[locale].recordRange(formatPercent(record.edgeLowPct, 2), formatPercent(record.edgeHighPct, 2));
}

/** Both calendar setups. `full` adds the rule, the option estimate and the dates. */
export function SwingRecords({ locale, full = false }: { locale: Locale; full?: boolean }) {
  const copy = SWING_COPY[locale];

  function row(setupId: SwingSetupId) {
    const record = SWING_RECORDS[setupId];
    return (
      <article className="record" key={setupId}>
        <header className="toolbar-row">
          <h3>{copy.setups[setupId].name}</h3>
          {record ? <VerdictTag locale={locale} verdict={record.verdict} /> : null}
        </header>
        {full ? <p>{copy.setups[setupId].rule}</p> : null}
        {record ? (
          <>
            <div>
              <EdgeBar limit={SWING_LIMIT} record={record} />
              <EdgeEnds locale={locale} />
            </div>
            {full ? (
              <dl className="facts">
                <div>
                  <dt>{copy.recordEdge}</dt>
                  <dd>
                    {formatPercent(record.edgePct, 2)} <small>{rangeText(record, locale)}</small>
                  </dd>
                </div>
                <div>
                  <dt>{copy.recordWins}</dt>
                  <dd>
                    {record.winRatePct.toFixed(0)}%{" "}
                    <small>
                      {copy.record(record.signals.toLocaleString("en-US"), record.from.slice(0, 4), record.to.slice(0, 4))}
                    </small>
                  </dd>
                </div>
                <div>
                  <dt>{copy.recordOption}</dt>
                  <dd>{formatPercent(record.modelledOptionReturnPct)}</dd>
                </div>
              </dl>
            ) : (
              <p className="muted">
                {formatPercent(record.edgePct, 2)}, {copy.record(record.signals.toLocaleString("en-US"), record.from.slice(0, 4), record.to.slice(0, 4))}
              </p>
            )}
          </>
        ) : (
          <p className="muted">{copy.noRecord}</p>
        )}
      </article>
    );
  }

  return <div className={full ? "record-grid" : "record-list"}>{SWING_SETUP_IDS.map(row)}</div>;
}

export function RecordsView({ locale }: { locale: Locale }) {
  const copy = UI_COPY[locale];
  const proven = [...Object.values(SWING_RECORDS), ...Object.values(HOURLY_RECORDS)].filter((record) => record?.verdict === "edge").length;
  return (
    <>
      <h1>{proven > 0 ? copy.someProven(proven) : copy.noneProven}</h1>
      <section className="panel">
        <div className="panel-inner">
          <h2>{copy.swingRecords}</h2>
          <SwingRecords full locale={locale} />
        </div>
      </section>
      <section className="panel">
        <div className="panel-inner">
          <h2>{copy.hourlyRecords}</h2>
          <div className="hourly-records-head">
            <p className="muted">{copy.hourlyMeasure}</p>
            <EdgeEnds locale={locale} />
          </div>
          <ul className="hourly-records">
            {STRATEGY_IDS.map((strategyId) => {
              const record = HOURLY_RECORDS[strategyId];
              return (
                <li key={strategyId}>
                  <div>
                    <h3>
                      {STRATEGY_NAMES[locale][strategyId]}<DirectionTag direction={STRATEGY_DIRECTIONS[strategyId]} />
                    </h3>
                    {record ? (
                      <p className="muted">
                        {copy.signals(record.signals.toLocaleString("en-US"), record.from.slice(0, 4), record.to.slice(0, 4))}
                      </p>
                    ) : (
                      <p className="muted">{SWING_COPY[locale].noRecord}</p>
                    )}
                  </div>
                  {record ? (
                    <>
                      <EdgeBar limit={HOURLY_LIMIT} record={record} />
                      <p>
                        <strong>{formatPercent(record.edgePct, 2)}</strong> <span className="muted">{rangeText(record, locale)}</span>
                      </p>
                      <VerdictTag locale={locale} verdict={record.verdict} />
                    </>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </>
  );
}
