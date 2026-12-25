"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { HourlySummary, HourlyView } from "@/components/hourly-view";
import { OptionStudy } from "@/components/option-study";
import { PaperTrades } from "@/components/paper-trades";
import { SwingBoard } from "@/components/swing-board";
import { RecordsView, SwingRecords } from "@/components/track-record";
import { useLocale, useTheme } from "@/components/use-preference";
import { useRequest } from "@/components/use-request";
import { SWING_COPY } from "@/lib/swing/copy";
import type { SwingBoardResponse } from "@/lib/swing/types";
import type { WatchlistResponse } from "@/lib/types";
import { UI_COPY } from "@/lib/ui-copy";

const REFRESH_AFTER_MS = 10 * 60 * 1000;

/** One tab per page. The address after # names the tab, and for Hourly the stock too. */
const VIEWS = ["calendar", "hourly", "paper", "records"] as const;
type View = (typeof VIEWS)[number];

function subscribeToHash(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

function readView(hash: string): { view: View; ticker: string | null } {
  const [name, ticker] = hash.replace(/^#/, "").split("/");
  const view = VIEWS.find((candidate) => candidate === name) ?? "calendar";
  let symbol = "";
  try {
    symbol = decodeURIComponent(ticker ?? "").toUpperCase();
  } catch {
    // A broken link such as #hourly/%E0 opens the list.
  }
  return { view, ticker: view === "hourly" && symbol ? symbol : null };
}

function ThemeIcon({ dark }: { dark: boolean }) {
  return (
    <svg aria-hidden="true" fill="none" height="22" stroke="currentColor" strokeLinecap="round" strokeWidth="2" viewBox="0 0 24 24" width="22">
      {dark ? (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      ) : (
        <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" strokeLinejoin="round" />
      )}
    </svg>
  );
}

export function AnalyzerClient() {
  const [locale, setLocale] = useLocale();
  const [theme, setTheme] = useTheme();
  const hash = useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash,
    () => "",
  );
  const { view, ticker } = readView(hash);
  const swing = useRequest<SwingBoardResponse>("/api/swing", REFRESH_AFTER_MS);
  const watchlist = useRequest<WatchlistResponse>("/api/watchlist", REFRESH_AFTER_MS);
  const copy = UI_COPY[locale];
  const firstHash = useRef(hash);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    if (firstHash.current !== hash) {
      firstHash.current = hash;
      // A link such as #records/options opens the page at that section.
      const section = document.getElementById(hash.slice(1));
      if (section) {
        section.scrollIntoView?.();
      } else {
        window.scrollTo?.(0, 0);
      }
    }
  }, [hash]);

  return (
    <div className="page-shell">
      <header className="topbar">
        <nav aria-label={copy.nav.label} className="tabs">
          {VIEWS.map((name) => (
            <a aria-current={name === view ? "page" : undefined} href={`#${name}`} key={name}>
              {copy.nav[name]}
            </a>
          ))}
        </nav>
        <div className="page-controls">
          <div aria-label={copy.language} className="language" role="group">
            <button aria-pressed={locale === "en"} lang="en" type="button" onClick={() => setLocale("en")}>
              English
            </button>
            <button aria-pressed={locale === "es"} lang="es" type="button" onClick={() => setLocale("es")}>
              Español
            </button>
          </div>
          <button
            aria-label={theme === "dark" ? copy.lightMode : copy.darkMode}
            className="icon-button"
            title={theme === "dark" ? copy.lightMode : copy.darkMode}
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            <ThemeIcon dark={theme === "dark"} />
          </button>
        </div>
      </header>

      <main>
        {view === "calendar" ? (
          <>
            <SwingBoard locale={locale} request={swing} />
            <div className="two-up">
              <section className="panel">
                <div className="panel-inner">
                  <h2>{copy.hourly}</h2>
                  <HourlySummary locale={locale} request={watchlist} />
                </div>
              </section>
              <section className="panel">
                <div className="panel-inner">
                  <h2>{copy.nav.records}</h2>
                  <SwingRecords locale={locale} />
                </div>
              </section>
            </div>
          </>
        ) : null}
        {view === "hourly" ? <HourlyView locale={locale} request={watchlist} theme={theme} ticker={ticker} /> : null}
        {view === "paper" ? <PaperTrades locale={locale} /> : null}
        {view === "records" ? (
          <>
            <RecordsView locale={locale} />
            <OptionStudy locale={locale} />
          </>
        ) : null}
      </main>

      <footer className="disclaimer">{SWING_COPY[locale].disclaimer}</footer>
    </div>
  );
}
