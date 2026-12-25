"use client";

import {
  CandlestickSeries,
  createChart,
  createSeriesMarkers,
  LineSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type SeriesMarker,
  type TickMarkFormatter,
  TickMarkType,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/swing/copy";
import type { ThemeMode } from "@/lib/theme";
import type { ChartAnnotation, EnrichedCandle } from "@/lib/types";
import { UI_COPY } from "@/lib/ui-copy";

const CHART_THEME = {
  light: {
    background: "#ffffff",
    text: "#565b7e",
    grid: "#eef0f6",
    border: "#d3d7e6",
    up: "#0b7540",
    down: "#b3261e",
    ma20: "#0a84a8",
    ma40: "#b06a00",
    ma100: "#a8326b",
    ma200: "#6d4bd1",
  },
  dark: {
    background: "#181c3a",
    text: "#a9afd4",
    grid: "#232849",
    border: "#323862",
    up: "#5bd69a",
    down: "#ff8d85",
    ma20: "#5cc8e6",
    ma40: "#e2a549",
    ma100: "#f08ab8",
    ma200: "#b79bff",
  },
} as const;

/** Engine colors that would vanish on a white background. */
const DARKER_ON_LIGHT: Record<string, string> = {
  "#eab308": "#8a6100",
  "#22c55e": "#14803c",
  "#38bdf8": "#0369a1",
  "#f97316": "#c2410c",
};

function annotationColor(color: string, theme: ThemeMode): string {
  return theme === "light" ? (DARKER_ON_LIGHT[color] ?? color) : color;
}

const MARKET_TIME_ZONE = "America/New_York";
function buildFormatters(locale: Locale) {
  const language = locale === "es" ? "es" : "en-US";
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language, { timeZone: MARKET_TIME_ZONE, ...options });
  return {
    time: format({ hour: "2-digit", minute: "2-digit", hour12: false }),
    day: format({ month: "short", day: "numeric" }),
    month: format({ month: "short", year: "2-digit" }),
    year: format({ year: "numeric" }),
    crosshair: format({ month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
  };
}

function toTimestamp(value: string): UTCTimestamp {
  return Math.floor(new Date(value).getTime() / 1000) as UTCTimestamp;
}

function timeToDate(time: Time): Date {
  if (typeof time === "number") {
    return new Date(time * 1000);
  }

  if (typeof time === "string") {
    return new Date(time);
  }

  const month = String(time.month).padStart(2, "0");
  const day = String(time.day).padStart(2, "0");
  return new Date(`${time.year}-${month}-${day}T00:00:00Z`);
}

function buildTickFormatter(formatters: ReturnType<typeof buildFormatters>): TickMarkFormatter {
  return (time, tickMarkType) => {
    const date = timeToDate(time);
    switch (tickMarkType) {
      case TickMarkType.DayOfMonth:
        return formatters.day.format(date);
      case TickMarkType.Month:
        return formatters.month.format(date);
      case TickMarkType.Year:
        return formatters.year.format(date);
      default:
        return formatters.time.format(date);
    }
  };
}

function addMaSeries(chart: IChartApi, candles: EnrichedCandle[], accessor: (candle: EnrichedCandle) => number | null, color: string) {
  const series = chart.addSeries(LineSeries, {
    color,
    lineWidth: 2,
    lastValueVisible: false,
    priceLineVisible: false,
    crosshairMarkerVisible: false,
  });

  series.setData(
    candles
      .map((candle) => ({ time: toTimestamp(candle.time), value: accessor(candle) }))
      .filter((point): point is { time: UTCTimestamp; value: number } => typeof point.value === "number"),
  );
}

function addAnnotation(
  chart: IChartApi,
  series: ISeriesApi<"Candlestick">,
  annotation: ChartAnnotation,
  markers: SeriesMarker<UTCTimestamp>[],
  theme: ThemeMode,
) {
  const color = annotationColor(annotation.color, theme);
  if (annotation.type === "horizontalLine" && typeof annotation.value === "number") {
    series.createPriceLine({
      price: annotation.value,
      title: annotation.label,
      color,
      lineWidth: 2,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
    });
    return;
  }

  if (annotation.type === "marker" && annotation.point) {
    markers.push({
      time: toTimestamp(annotation.point.time),
      position: "aboveBar",
      color,
      shape: "circle",
      text: annotation.label,
    });
    return;
  }

  if (annotation.type === "trendLine" && annotation.points) {
    const lineSeries = chart.addSeries(LineSeries, {
      color,
      lineWidth: 2,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      lineStyle: LineStyle.Solid,
    });
    lineSeries.setData(
      annotation.points.map((point) => ({
        time: toTimestamp(point.time),
        value: point.value,
      })),
    );
  }
}

/** Leaves room on the right so the latest candle's label is not cut off. */
function showAll(chart: IChartApi | null, count: number) {
  if (!chart) {
    return;
  }
  const labelRoom = 60 / Math.max(180, chart.timeScale().width() || 180);
  chart.timeScale().setVisibleLogicalRange({ from: 0, to: count / (1 - labelRoom) });
}

function StrategyChartCanvas({
  candles,
  annotations,
  height,
  locale,
  theme,
}: {
  candles: EnrichedCandle[];
  annotations: ChartAnnotation[];
  height: number;
  locale: Locale;
  theme: ThemeMode;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  // Labels change with every render; the chart should only be rebuilt when their content does.
  const annotationKey = JSON.stringify(annotations);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }

    const palette = CHART_THEME[theme];
    const formatters = buildFormatters(locale);
    const chart = createChart(host, {
      layout: {
        background: { color: palette.background },
        textColor: palette.text,
        fontFamily: getComputedStyle(document.body).fontFamily,
      },
      localization: {
        locale: locale === "es" ? "es" : "en-US",
        timeFormatter: (time: Time) => formatters.crosshair.format(timeToDate(time)),
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: palette.grid },
      },
      // Let the page scroll when a finger or the wheel passes over the chart.
      handleScroll: { mouseWheel: false, vertTouchDrag: false },
      handleScale: { mouseWheel: false },
      width: host.clientWidth,
      height,
      timeScale: {
        borderColor: palette.border,
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: buildTickFormatter(formatters),
      },
      rightPriceScale: {
        borderColor: palette.border,
      },
    });
    chartRef.current = chart;

    // Rising candles are hollow and falling ones are solid, so color is not the only cue.
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: palette.background,
      downColor: palette.down,
      borderVisible: true,
      borderUpColor: palette.up,
      borderDownColor: palette.down,
      wickUpColor: palette.up,
      wickDownColor: palette.down,
    });

    candleSeries.setData(
      candles.map((candle) => ({
        time: toTimestamp(candle.time),
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
      })),
    );

    addMaSeries(chart, candles, (candle) => candle.ma20, palette.ma20);
    addMaSeries(chart, candles, (candle) => candle.ma40, palette.ma40);
    addMaSeries(chart, candles, (candle) => candle.ma100, palette.ma100);
    addMaSeries(chart, candles, (candle) => candle.ma200, palette.ma200);

    const markers: SeriesMarker<UTCTimestamp>[] = [];
    for (const annotation of JSON.parse(annotationKey) as ChartAnnotation[]) {
      addAnnotation(chart, candleSeries, annotation, markers, theme);
    }
    const seriesMarkers = createSeriesMarkers(candleSeries, markers);

    showAll(chart, candles.length);

    const resizeObserver = new ResizeObserver(() => chart.applyOptions({ width: host.clientWidth }));
    resizeObserver.observe(host);

    return () => {
      resizeObserver.disconnect();
      seriesMarkers.detach();
      chartRef.current = null;
      chart.remove();
    };
  }, [annotationKey, candles, height, locale, theme]);

  return <div ref={hostRef} style={{ height }} onDoubleClick={() => showAll(chartRef.current, candles.length)} />;
}

function Legend({ annotations, locale, theme }: { annotations: ChartAnnotation[]; locale: Locale; theme: ThemeMode }) {
  const palette = CHART_THEME[theme];
  const averages = [
    { count: 20, color: palette.ma20 },
    { count: 40, color: palette.ma40 },
    { count: 100, color: palette.ma100 },
    { count: 200, color: palette.ma200 },
  ];
  return (
    <ul className="chart-legend">
      {averages.map(({ count, color }) => (
        <li key={count}>
          <span aria-hidden="true" className="legend-line" style={{ background: color }} />
          {UI_COPY[locale].average(count)}
        </li>
      ))}
      {annotations.map((annotation) => (
        <li key={annotation.id}>
          <span
            aria-hidden="true"
            className={`legend-line ${annotation.type}`}
            style={{ color: annotationColor(annotation.color, theme) }}
          />
          {annotation.label}
        </li>
      ))}
    </ul>
  );
}

/** Hourly candles with averages and the selected strategy's lines. */
export function StrategyChart({
  candles,
  annotations,
  label,
  locale,
  theme,
}: {
  candles: EnrichedCandle[];
  annotations: ChartAnnotation[];
  label: string;
  locale: Locale;
  theme: ThemeMode;
}) {
  const copy = UI_COPY[locale];
  const [isExpanded, setIsExpanded] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const chart = { annotations, candles, locale, theme };

  useEffect(() => {
    if (isExpanded) {
      dialogRef.current?.showModal();
    }
  }, [isExpanded]);

  return (
    <figure className="strategy-chart">
      <div aria-label={label} className="chart-frame" role="img">
        <StrategyChartCanvas {...chart} height={400} />
      </div>
      <figcaption className="toolbar-row">
        <Legend annotations={annotations} locale={locale} theme={theme} />
        <button className="ghost-button" type="button" onClick={() => setIsExpanded(true)}>
          {copy.expand}
        </button>
      </figcaption>
      {isExpanded ? (
        <dialog aria-label={label} className="chart-dialog" ref={dialogRef} onClose={() => setIsExpanded(false)}>
          <button className="ghost-button" type="button" onClick={() => dialogRef.current?.close()}>
            {copy.close}
          </button>
          <StrategyChartCanvas {...chart} height={Math.max(320, window.innerHeight - 220)} />
          <Legend annotations={annotations} locale={locale} theme={theme} />
        </dialog>
      ) : null}
    </figure>
  );
}
