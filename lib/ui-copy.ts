import { formatPercent, type Locale } from "@/lib/swing/copy";
import type { SetupRecord } from "@/lib/swing/types";
import type { StrategyId } from "@/lib/types";

/** Short names for the seven hourly strategies. The Spanish ones are the guide's own. */
export const STRATEGY_NAMES: Record<Locale, Record<StrategyId, string>> = {
  en: {
    pm40_hour: "Pullback to the 40-hour average",
    bear_channel: "Falling channel breakout",
    regular_or_strong_drop: "Regular or strong drop",
    strong_floor: "Strong floor",
    first_gap_up: "First gap up",
    put_first_red_10am: "First red candle, 10 AM",
    put_bear_channel: "Falling channel rejection",
  },
  es: {
    pm40_hour: "PM 40 en Hora",
    bear_channel: "Canal Bajista",
    regular_or_strong_drop: "Caída Regular/Fuerte",
    strong_floor: "Piso Fuerte",
    first_gap_up: "Primer Gap al Alza",
    put_first_red_10am: "Primera Vela Roja 10 AM",
    put_bear_channel: "PUT Canal Bajista",
  },
};

interface UiCopy {
  nav: { label: string; calendar: string; hourly: string; paper: string; records: string };
  language: string;
  darkMode: string;
  lightMode: string;
  retry: string;
  today: string;
  tomorrow: string;
  loadingBoard: string;
  boardError: string;
  sellToday: (symbols: string) => string;
  oneNew: (symbol: string, buy: string, sell: string) => string;
  manyNew: (count: number, buy: string) => string;
  oneMissed: (symbol: string) => string;
  manyMissed: (count: number) => string;
  nothingNew: string;
  nothingAtAll: string;
  nextSale: (symbols: string, when: string) => string;
  checked: (count: number, date: string) => string;
  market: {
    closed_day: (next: string) => string;
    before_open: string;
    open: string;
    after_close: (next: string) => string;
    checking: string;
  };
  stale: (have: string, missing: string) => string;
  calendar: string;
  closedDay: string;
  sell: string;
  buyUpTo: (price: string) => string;
  bought: (price: string) => string;
  now: (price: string) => string;
  nothingToDo: string;
  buyEvent: (symbol: string) => string;
  sellEvent: (symbol: string) => string;
  onlyUpTo: (price: string) => string;
  sellIfBought: string;
  orEarlier: (stop: string, target: string) => string;
  followsRules: string;
  plan: (symbol: string) => string;
  runningDay: (symbol: string, day: number, total: number) => string;
  buyOn: (date: string) => string;
  returnSoFar: string;
  lastClose: string;
  boughtAt: string;
  skipAbove: string;
  missedBuy: (date: string) => string;
  buyLimit: string;
  chartError: string;
  chartLabel: (symbol: string) => string;
  average200: string;
  record: {
    edge: (edge: string, count: string) => string;
    promising: (edge: string, count: string) => string;
    unproven: (count: string) => string;
    loses: (edge: string, count: string) => string;
    too_few: (count: string) => string;
  };
  hourlyLink: (symbol: string) => string;
  hourly: string;
  allStocks: (count: number) => string;
  rules: (met: number, total: number) => string;
  rulesPercent: (percent: string) => string;
  worse: string;
  better: string;
  fullMatches: (matches: number, total: number) => string;
  noFullMatch: (total: number) => string;
  hourlyLoading: string;
  hourlyError: string;
  updated: (time: string) => string;
  refresh: string;
  refreshing: string;
  groupMet: string;
  groupNotMet: string;
  groupFailed: string;
  tickerLabel: string;
  tickerPlaceholder: string;
  analyze: string;
  back: string;
  loadingSymbol: (symbol: string) => string;
  symbolError: (symbol: string) => string;
  usesClosedHour: (time: string, close: string, now: string, move: string) => string;
  guideName: (name: string) => string;
  chartHourly: (symbol: string) => string;
  average: (count: number) => string;
  expand: string;
  close: string;
  strategies: string;
  checklist: string;
  passed: string;
  failed: string;
  avgVolume: string;
  dayVolume: string;
  ma40: string;
  dailySupport: string;
  hourlyNote: string;
  noneProven: string;
  someProven: (count: number) => string;
  swingRecords: string;
  hourlyRecords: string;
  hourlyMeasure: string;
  signals: (count: string, from: string, to: string) => string;
}

export const UI_COPY: Record<Locale, UiCopy> = {
  en: {
    nav: { label: "Pages", calendar: "Calendar", hourly: "Hourly", paper: "Paper trades", records: "Track record" },
    language: "Language",
    darkMode: "Dark mode",
    lightMode: "Light mode",
    retry: "Try again",
    today: "today",
    tomorrow: "tomorrow",
    loadingBoard: "Checking today's setups...",
    boardError: "Could not check today's setups.",
    sellToday: (symbols) => `Sell ${symbols} today.`,
    oneNew: (symbol, buy, sell) => `One new trade: ${symbol} call, buy ${buy}, sell by ${sell}.`,
    manyNew: (count, buy) => `${count} new trades to buy ${buy}.`,
    oneMissed: (symbol) => `${symbol} call: the buy was at today's open.`,
    manyMissed: (count) => `${count} trades: the buy was at today's open.`,
    nothingNew: "Nothing new to buy.",
    nothingAtAll: "Nothing new to buy, and no trades running.",
    nextSale: (symbols, when) => `Next sale: ${symbols} by ${when}.`,
    checked: (count, date) => `${count} stocks checked at the ${date} close.`,
    market: {
      closed_day: (next) => `Market closed today; next check after the ${next} close.`,
      before_open: "Market opens at 9:30 AM New York time; next check after today's close.",
      open: "Market open; next check after today's close.",
      after_close: (next) => `Market closed; next check after the ${next} close.`,
      checking: "Today's close is being checked.",
    },
    stale: (have, missing) => `These are the ${have} results. The ${missing} close has not arrived yet, so check again before trading.`,
    calendar: "Trades by day",
    closedDay: "Market closed",
    sell: "SELL",
    buyUpTo: (price) => `Buy up to ${price}`,
    bought: (price) => `bought ${price}`,
    now: (price) => `now ${price}`,
    nothingToDo: "Nothing to do",
    buyEvent: (symbol) => `Buy ${symbol} at the open`,
    sellEvent: (symbol) => `Sell ${symbol}`,
    onlyUpTo: (price) => `Only up to ${price}`,
    sellIfBought: "If you bought it",
    orEarlier: (stop, target) => `Earlier if it reaches ${stop} (stop) or ${target} (target)`,
    followsRules: "Running trades follow the rules, not your own account.",
    plan: (symbol) => `${symbol}, the plan`,
    runningDay: (symbol, day, total) => `${symbol}, day ${day} of ${total}`,
    buyOn: (date) => `Buy on ${date}`,
    returnSoFar: "Return so far",
    lastClose: "Last close",
    boughtAt: "Bought at",
    skipAbove: "skip it if it opens higher",
    missedBuy: (date) => `The buy was at the open on ${date}. Buying later is not what was tested.`,
    buyLimit: "Buy limit",
    chartError: "Could not load the chart.",
    chartLabel: (symbol) => `Daily candles for ${symbol} with the plan's levels`,
    average200: "200-day average",
    record: {
      edge: (edge, count) => `Averaged ${edge} beyond just holding the stock over ${count} past trades.`,
      promising: (edge, count) => `Averaged ${edge} beyond just holding the stock over ${count} past trades, which could still be luck.`,
      unproven: (count) => `Not clearly better than just holding the stock over ${count} past trades.`,
      loses: (edge, count) => `Averaged ${edge} against just holding the stock over ${count} past trades.`,
      too_few: (count) => `Only ${count} past trades to go by.`,
    },
    hourlyLink: (symbol) => `Hourly rules for ${symbol}`,
    hourly: "Hourly strategies",
    allStocks: (count) => `See all ${count} stocks`,
    rules: (met, total) => `${met} of ${total} rules`,
    rulesPercent: (percent) => `${percent} of rules`,
    worse: "worse than holding",
    better: "better",
    fullMatches: (matches, total) => `${matches} of ${total} stocks ${matches === 1 ? "meets" : "meet"} every hourly rule.`,
    noFullMatch: (total) => `None of the ${total} stocks meets every hourly rule.`,
    hourlyLoading: "Checking the hourly strategies...",
    hourlyError: "Could not check the hourly strategies.",
    updated: (time) => `Updated ${time}`,
    refresh: "Refresh",
    refreshing: "Refreshing...",
    groupMet: "Every rule met",
    groupNotMet: "Not every rule met",
    groupFailed: "Could not check",
    tickerLabel: "Ticker",
    tickerPlaceholder: "Any ticker, like SPY",
    analyze: "Analyze",
    back: "All stocks",
    loadingSymbol: (symbol) => `Checking ${symbol}...`,
    symbolError: (symbol) => `Could not check ${symbol}.`,
    usesClosedHour: (time, close, now, move) =>
      `The rules used the candle that closed ${time}, at ${close}. The price now is ${now} (${move}).`,
    guideName: (name) => `${name} in the Cardona guide`,
    chartHourly: (symbol) => `Hourly candles for ${symbol}`,
    average: (count) => `${count}-hour average`,
    expand: "Expand",
    close: "Close",
    strategies: "Strategies",
    checklist: "Rule checklist",
    passed: "Met",
    failed: "Not met",
    avgVolume: "Usual hourly volume",
    dayVolume: "Volume, latest day",
    ma40: "40-hour average",
    dailySupport: "Daily support",
    hourlyNote:
      "The Cardona guide makes its final decisions on hourly candles after 11:00 AM New York time. It was written for SPY, so drop and volume rules are scaled to how much each stock normally moves and trades.",
    noneProven: "No setup has proven it beats just holding the stock.",
    someProven: (count) => `${count} ${count === 1 ? "setup has" : "setups have"} strong evidence of beating just holding the stock.`,
    swingRecords: "Calendar setups",
    hourlyRecords: "Hourly strategies",
    hourlyMeasure: "Measured 10 trading days after each signal.",
    signals: (count, from, to) => `${count} signals, ${from} to ${to}`,
  },
  es: {
    nav: { label: "Páginas", calendar: "Calendario", hourly: "Por hora", paper: "En papel", records: "Historial" },
    language: "Idioma",
    darkMode: "Modo oscuro",
    lightMode: "Modo claro",
    retry: "Intentar de nuevo",
    today: "hoy",
    tomorrow: "mañana",
    loadingBoard: "Revisando las oportunidades de hoy...",
    boardError: "No se pudieron revisar las oportunidades de hoy.",
    sellToday: (symbols) => `Vender ${symbols} hoy.`,
    oneNew: (symbol, buy, sell) => `Una operación nueva: CALL de ${symbol}, comprar ${buy}, vender a más tardar ${sell}.`,
    manyNew: (count, buy) => `${count} operaciones nuevas para comprar ${buy}.`,
    oneMissed: (symbol) => `CALL de ${symbol}: la compra era en la apertura de hoy.`,
    manyMissed: (count) => `${count} operaciones: la compra era en la apertura de hoy.`,
    nothingNew: "Nada nuevo que comprar.",
    nothingAtAll: "Nada nuevo que comprar y ninguna operación en curso.",
    nextSale: (symbols, when) => `Próxima venta: ${symbols}, a más tardar ${when}.`,
    checked: (count, date) => `${count} acciones revisadas al cierre del ${date}.`,
    market: {
      closed_day: (next) => `Mercado cerrado hoy; próxima revisión tras el cierre del ${next}.`,
      before_open: "El mercado abre a las 9:30 AM, hora de Nueva York; próxima revisión tras el cierre de hoy.",
      open: "Mercado abierto; próxima revisión tras el cierre de hoy.",
      after_close: (next) => `Mercado cerrado; próxima revisión tras el cierre del ${next}.`,
      checking: "Se está revisando el cierre de hoy.",
    },
    stale: (have, missing) =>
      `Estos son los resultados del ${have}. El cierre del ${missing} todavía no ha llegado; revisa de nuevo antes de operar.`,
    calendar: "Operaciones por día",
    closedDay: "Mercado cerrado",
    sell: "VENDER",
    buyUpTo: (price) => `Comprar hasta ${price}`,
    bought: (price) => `compra ${price}`,
    now: (price) => `ahora ${price}`,
    nothingToDo: "Nada que hacer",
    buyEvent: (symbol) => `Comprar ${symbol} en la apertura`,
    sellEvent: (symbol) => `Vender ${symbol}`,
    onlyUpTo: (price) => `Solo hasta ${price}`,
    sellIfBought: "Si la compraste",
    orEarlier: (stop, target) => `Antes si llega a ${stop} (stop) o ${target} (objetivo)`,
    followsRules: "Las operaciones en curso siguen las reglas, no tu cuenta.",
    plan: (symbol) => `${symbol}, el plan`,
    runningDay: (symbol, day, total) => `${symbol}, día ${day} de ${total}`,
    buyOn: (date) => `Comprar el ${date}`,
    returnSoFar: "Resultado hasta ahora",
    lastClose: "Último cierre",
    boughtAt: "Compra",
    skipAbove: "no compres si abre más arriba",
    missedBuy: (date) => `La compra era en la apertura del ${date}. Comprar más tarde no es lo que se probó.`,
    buyLimit: "Límite",
    chartError: "No se pudo cargar el gráfico.",
    chartLabel: (symbol) => `Velas diarias de ${symbol} con los niveles del plan`,
    average200: "Promedio de 200 días",
    record: {
      edge: (edge, count) => `En promedio ${edge} por encima de mantener la acción en ${count} operaciones pasadas.`,
      promising: (edge, count) =>
        `En promedio ${edge} por encima de mantener la acción en ${count} operaciones pasadas, pero aún podría ser suerte.`,
      unproven: (count) => `No es claramente mejor que mantener la acción en ${count} operaciones pasadas.`,
      loses: (edge, count) => `En promedio ${edge} frente a mantener la acción en ${count} operaciones pasadas.`,
      too_few: (count) => `Solo ${count} operaciones pasadas para juzgar.`,
    },
    hourlyLink: (symbol) => `Reglas por hora de ${symbol}`,
    hourly: "Estrategias por hora",
    allStocks: (count) => `Ver las ${count} acciones`,
    rules: (met, total) => `${met} de ${total} reglas`,
    rulesPercent: (percent) => `${percent} de las reglas`,
    worse: "peor que mantener",
    better: "mejor",
    fullMatches: (matches, total) => `${matches} de ${total} acciones ${matches === 1 ? "cumple" : "cumplen"} todas las reglas por hora.`,
    noFullMatch: (total) => `Ninguna de las ${total} acciones cumple todas las reglas por hora.`,
    hourlyLoading: "Revisando las estrategias por hora...",
    hourlyError: "No se pudieron revisar las estrategias por hora.",
    updated: (time) => `Actualizado a las ${time}`,
    refresh: "Actualizar",
    refreshing: "Actualizando...",
    groupMet: "Todas las reglas cumplidas",
    groupNotMet: "Faltan reglas",
    groupFailed: "No se pudo revisar",
    tickerLabel: "Ticker",
    tickerPlaceholder: "Cualquier ticker, como SPY",
    analyze: "Analizar",
    back: "Todas las acciones",
    loadingSymbol: (symbol) => `Revisando ${symbol}...`,
    symbolError: (symbol) => `No se pudo revisar ${symbol}.`,
    usesClosedHour: (time, close, now, move) =>
      `Las reglas usaron la vela que cerró ${time}, a ${close}. El precio ahora es ${now} (${move}).`,
    guideName: (name) => `${name} en la guía de Cardona`,
    chartHourly: (symbol) => `Velas por hora de ${symbol}`,
    average: (count) => `Promedio de ${count} horas`,
    expand: "Ampliar",
    close: "Cerrar",
    strategies: "Estrategias",
    checklist: "Lista de reglas",
    passed: "Cumplida",
    failed: "No cumplida",
    avgVolume: "Volumen habitual por hora",
    dayVolume: "Volumen del último día",
    ma40: "PM40",
    dailySupport: "Soporte diario",
    hourlyNote:
      "La guía de Cardona toma sus decisiones finales con velas de una hora después de las 11:00 AM, hora de Nueva York. Fue escrita para SPY, así que las reglas de caída y volumen se ajustan a lo que cada acción suele moverse y negociar.",
    noneProven: "Ninguna estrategia ha demostrado superar a mantener la acción.",
    someProven: (count) =>
      `${count} ${count === 1 ? "estrategia tiene" : "estrategias tienen"} evidencia fuerte de superar a mantener la acción.`,
    swingRecords: "Estrategias del calendario",
    hourlyRecords: "Estrategias por hora",
    hourlyMeasure: "Medidas 10 días de mercado después de cada señal.",
    signals: (count, from, to) => `${count} señales, de ${from} a ${to}`,
  },
};

/** One plain sentence saying how far to trust a setup. */
export function recordSentence(record: SetupRecord, locale: Locale): string {
  const count = record.signals.toLocaleString("en-US");
  const edge = formatPercent(record.edgePct, 2);
  const copy = UI_COPY[locale].record;
  return record.verdict === "unproven" || record.verdict === "too_few"
    ? copy[record.verdict](count)
    : copy[record.verdict](edge, count);
}

/** "today", "tomorrow", a weekday within the week, or a date. */
export function whenLabel(dateKey: string, today: string, locale: Locale): string {
  const copy = UI_COPY[locale];
  const days = Math.round((Date.parse(dateKey) - Date.parse(today)) / (24 * 60 * 60 * 1000));
  if (days === 0) {
    return copy.today;
  }
  if (days === 1) {
    return copy.tomorrow;
  }
  const date = new Date(`${dateKey}T00:00:00Z`);
  const language = locale === "es" ? "es" : "en-US";
  const text =
    days > 1 && days < 7
      ? date.toLocaleDateString(language, { timeZone: "UTC", weekday: "long" })
      : date.toLocaleDateString(language, { timeZone: "UTC", month: "short", day: "numeric" });
  return locale === "es" ? `el ${text}` : text;
}
