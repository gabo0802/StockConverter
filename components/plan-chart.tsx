"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { getNewYorkDateKey } from "@/lib/indicators";
import { tradingDaysBetween } from "@/lib/market-clock";
import { formatDate, formatPrice, SWING_COPY, type Locale } from "@/lib/swing/copy";
import type { CalendarTrade } from "@/lib/swing/today";
import type { EnrichedCandle } from "@/lib/types";
import { UI_COPY } from "@/lib/ui-copy";

const LABEL_WIDTH = 78;
const TOP = 28;
const BOTTOM = 26;

/** Daily candles with the plan drawn on the days it covers, including the days still ahead. */
export function PlanChart({ candles, trade, locale }: { candles: EnrichedCandle[]; trade: CalendarTrade; locale: Locale }) {
  const copy = UI_COPY[locale];
  const swing = SWING_COPY[locale];
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(640);
  const [hovered, setHovered] = useState<number | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, entry.contentRect.width)));
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const height = width < 480 ? 290 : 380;
  const shown = candles.slice(width < 480 ? -26 : -44);
  const last = shown.at(-1);
  if (!last) {
    return null;
  }

  const lastDate = getNewYorkDateKey(last.time);
  const daysAhead = Math.max(0, tradingDaysBetween(lastDate, trade.end));
  const plotWidth = width - LABEL_WIDTH;
  const step = plotWidth / (shown.length + daysAhead + 1);
  const x = (index: number) => step * (index + 0.5);

  const entry = trade.kind === "new" ? trade.card.plan.maxEntry : trade.trade.entry;
  const levels = [
    { id: "target", label: swing.target, value: trade.target },
    { id: "entry", label: trade.kind === "new" ? copy.buyLimit : copy.boughtAt, value: entry },
    { id: "stop", label: swing.stop, value: trade.stop },
  ];
  const low = Math.min(trade.stop, ...shown.map((candle) => candle.low));
  const high = Math.max(trade.target, ...shown.map((candle) => candle.high));
  const margin = (high - low) * 0.05;
  const y = (value: number) => TOP + (height - TOP - BOTTOM) * (1 - (value - low + margin) / (high - low + 2 * margin));

  const entryIndex = shown.findIndex((candle) => getNewYorkDateKey(candle.time) >= trade.start);
  const zoneStart = entryIndex >= 0 ? x(entryIndex) - step / 2 : trade.start > lastDate ? x(shown.length) - step / 2 : 0;
  const exitX = x(shown.length - 1 + daysAhead);

  const average = shown.flatMap((candle, index) =>
    candle.ma200 !== null && candle.ma200 >= low - margin && candle.ma200 <= high + margin ? [[x(index), y(candle.ma200)] as const] : [],
  );
  const body = Math.max(3, step * 0.58);
  const hoveredCandle = hovered === null ? null : shown[hovered];

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    const position = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const index = Math.floor(position / step);
    setHovered(index >= 0 && index < shown.length ? index : null);
  }

  return (
    <div className="plan-chart" ref={hostRef}>
      <svg
        aria-label={copy.chartLabel(trade.symbol)}
        height={height}
        role="img"
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        onPointerLeave={() => setHovered(null)}
        onPointerMove={onPointerMove}
      >
        <rect className="plan-zone gain" height={y(entry) - y(trade.target)} width={Math.max(0, exitX - zoneStart)} x={zoneStart} y={y(trade.target)} />
        <rect className="plan-zone loss" height={y(trade.stop) - y(entry)} width={Math.max(0, exitX - zoneStart)} x={zoneStart} y={y(entry)} />
        {average.length > 1 ? (
          <>
            <polyline className="plan-average" points={average.map((point) => point.join(",")).join(" ")} />
            <text className="plan-note halo" x={average[0][0]} y={average[0][1] + 16}>
              {copy.average200}
            </text>
          </>
        ) : null}
        {shown.map((candle, index) => {
          const top = y(Math.max(candle.open, candle.close));
          const bottom = y(Math.min(candle.open, candle.close));
          return (
            <g className={candle.close >= candle.open ? "candle up" : "candle down"} key={candle.time}>
              <path d={`M${x(index)} ${y(candle.high)}V${top}M${x(index)} ${bottom}V${y(candle.low)}`} />
              <rect height={Math.max(1.4, bottom - top)} width={body} x={x(index) - body / 2} y={top} />
            </g>
          );
        })}
        {levels.map(({ id, label, value }) => (
          <g key={id}>
            <line className={`plan-level ${id}`} x1={zoneStart} x2={plotWidth} y1={y(value)} y2={y(value)} />
            <text className="plan-note" x={plotWidth + 6} y={y(value) - 3}>
              {label}
            </text>
            <text className="plan-value" x={plotWidth + 6} y={y(value) + 12}>
              {formatPrice(value)}
            </text>
          </g>
        ))}
        <line className="plan-exit" x1={exitX} x2={exitX} y1={TOP - 6} y2={height - BOTTOM} />
        {hoveredCandle ? (
          <text className="plan-note" x={2} y={14}>
            {formatDate(getNewYorkDateKey(hoveredCandle.time), locale)} · {formatPrice(hoveredCandle.open)} → {formatPrice(hoveredCandle.close)}
          </text>
        ) : (
          <text className="plan-value" textAnchor="end" x={exitX} y={14}>
            {swing.sellBy} {formatDate(trade.end, locale, { weekday: false })}
          </text>
        )}
        <text className="plan-note" x={2} y={height - 7}>
          {formatDate(getNewYorkDateKey(shown[0].time), locale, { weekday: false })}
        </text>
        <text className="plan-note" textAnchor="middle" x={x(shown.length - 1)} y={height - 7}>
          {formatDate(lastDate, locale, { weekday: false })}
        </text>
      </svg>
    </div>
  );
}
