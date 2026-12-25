"use client";

import { useRef, useState } from "react";
import { TradeCalendar } from "@/components/trade-calendar";
import { TradePlan } from "@/components/trade-plan";
import type { Request } from "@/components/use-request";
import { readMarketClock } from "@/lib/market-clock";
import { SWING_COPY, type Locale } from "@/lib/swing/copy";
import { describeStale, describeStatus, describeToday, listTrades } from "@/lib/swing/today";
import type { SwingBoardResponse } from "@/lib/swing/types";
import { UI_COPY } from "@/lib/ui-copy";

function Board({ board, locale }: { board: SwingBoardResponse; locale: Locale }) {
  const copy = SWING_COPY[locale];
  const [now] = useState(() => Date.now());
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const planRef = useRef<HTMLHeadingElement | null>(null);

  const clock = readMarketClock(now);
  const trades = listTrades(board, clock);
  const selected = trades.find((trade) => trade.key === selectedKey) ?? trades[0] ?? null;
  const stale = describeStale(board, now, locale);

  function select(key: string) {
    setSelectedKey(key);
    // The plan sits below the list on narrow screens, so take the reader there.
    if (window.matchMedia?.("(max-width: 1099px)").matches) {
      requestAnimationFrame(() => planRef.current?.focus());
    }
  }

  return (
    <>
      <div className="answer">
        <h1>{describeToday(trades, clock, locale)}</h1>
        <p className="muted">{describeStatus(board, clock, locale)}</p>
        {stale ? <p className="warning">{stale}</p> : null}
        {board.failedSymbols.length > 0 ? <p className="warning">{copy.failed(board.failedSymbols.join(", "))}</p> : null}
      </div>
      {selected ? (
        <>
          <TradeCalendar clock={clock} locale={locale} selectedKey={selected.key} trades={trades} onSelect={select} />
          <TradePlan key={selected.key} ref={planRef} locale={locale} trade={selected} />
        </>
      ) : null}
    </>
  );
}

export function SwingBoard({ request, locale }: { request: Request<SwingBoardResponse>; locale: Locale }) {
  const copy = UI_COPY[locale];
  if (request.data) {
    return <Board key={request.data.generatedAt} board={request.data} locale={locale} />;
  }
  if (request.loading) {
    return (
      <div aria-live="polite" className="answer">
        <h1>{copy.loadingBoard}</h1>
        <div aria-hidden="true" className="skeleton calendar-skeleton" />
      </div>
    );
  }
  return (
    <div className="answer" role="alert">
      <h1>{copy.boardError}</h1>
      <button className="primary-button" type="button" onClick={() => request.reload()}>
        {copy.retry}
      </button>
    </div>
  );
}
