"use client";

import { useEffect, useState } from "react";
import { OPTION_STUDY_COPY } from "@/lib/option-study/copy";
import type { OptionStudyStatus } from "@/lib/option-study/status";
import { formatDate, type Locale } from "@/lib/swing/copy";

function monthOf(dateKey: string, locale: Locale): string {
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString(locale === "es" ? "es" : "en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
}

function Progress({ status, locale }: { status: OptionStudyStatus; locale: Locale }) {
  const copy = OPTION_STUDY_COPY[locale];
  if (status.state !== "recording") {
    return <p>{status.state === "waiting" ? copy.waiting : copy.notSetUp}</p>;
  }
  return (
    <>
      <div className="swing-levels three">
        <div className="stat">
          {copy.daysRecorded}
          <strong>{status.daysRecorded}</strong>
          {status.missedDays > 0 ? <span className="muted">{copy.missedDays(status.missedDays)}</span> : null}
        </div>
        <div className="stat">
          {copy.lastRecorded}
          <strong>{formatDate(status.lastDay, locale)}</strong>
        </div>
        {status.ready ? null : (
          <div className="stat">
            {copy.readyOn}
            <strong>{monthOf(status.readyOn, locale)}</strong>
            <span className="muted">{copy.readyNote}</span>
          </div>
        )}
      </div>
      {status.ready ? <p>{copy.ready}</p> : null}
      {status.stalled ? <p className="error">{copy.stalled}</p> : null}
      {status.incompleteSymbols.length > 0 ? (
        <p className="muted">{copy.incomplete(status.incompleteSymbols.join(", "))}</p>
      ) : null}
    </>
  );
}

export function OptionStudy({ locale }: { locale: Locale }) {
  const copy = OPTION_STUDY_COPY[locale];
  const [status, setStatus] = useState<OptionStudyStatus | "failed" | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const response = await fetch("/api/option-study");
        if (!response.ok) {
          throw new Error(`Option study request failed with ${response.status}`);
        }
        setStatus((await response.json()) as OptionStudyStatus);
      } catch {
        setStatus("failed");
      }
    }
    void load();
  }, []);

  return (
    <section className="panel">
      <div className="panel-inner watchlist-wrap">
        <div>
          <h2>{copy.title}</h2>
          <p className="muted">{copy.intro}</p>
        </div>
        {status === "failed" ? <p className="error">{copy.loadError}</p> : null}
        {status && status !== "failed" ? <Progress locale={locale} status={status} /> : null}
      </div>
    </section>
  );
}
