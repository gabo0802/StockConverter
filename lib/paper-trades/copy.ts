import type { PaperTradeReason, PaperTradeStatus } from "@/lib/paper-trades/types";
import type { Locale } from "@/lib/swing/copy";

interface PaperCopy {
  title: string;
  intro: string;
  loading: string;
  loadError: string;
  retry: string;
  notSetUp: string;
  noRuns: string;
  noTrades: string;
  since: (start: string, last: string, sessions: number) => string;
  behind: string;
  wholeDayMissed: (date: string) => string;
  symbolsMissed: (date: string, symbols: string) => string;
  liveTitle: string;
  endedTitle: string;
  columns: { stock: string; result: string; holding: string; bought: string; plan: string; option: string };
  planValue: (limit: string, stop: string, target: string) => string;
  sellBy: (date: string) => string;
  signalOn: (date: string) => string;
  statuses: Record<PaperTradeStatus, string>;
  reasons: Record<PaperTradeReason, string>;
  dayOf: (day: number, total: number) => string;
  soFar: string;
  noneYet: string;
  holdingPending: string;
  optionQuote: (date: string, bid: string, ask: string) => string;
  optionResult: (percent: string) => string;
  optionNoResult: string;
  optionNone: string;
  late: string;
  earningsUnknown: string;
  missingDay: (date: string) => string;
  split: string;
  oldRules: (version: string) => string;
  why: string;
  showAll: (count: number) => string;
  summaryTitle: string;
  summaryIntro: string;
  tooEarly: string;
  progress: (finished: number, neededTrades: number, sessions: number, neededSessions: number) => string;
  skipped: (count: number) => string;
  live: string;
  backtest: string;
  backtestOption: string;
  liveOption: string;
  liveOptionNote: (count: number) => string;
  agrees: string;
  disagrees: string;
  range: (low: string, high: string) => string;
  trades: (count: string) => string;
  notes: string;
}

export const PAPER_COPY: Record<Locale, PaperCopy> = {
  en: {
    title: "Paper-trade log",
    intro:
      "Every new setup is written down after the close, before anyone knows how it ends, then followed to its stop, target or sell-by date. No real money is involved.",
    loading: "Loading the log...",
    loadError: "Could not load the paper-trade log.",
    retry: "Try again",
    notSetUp: "The log has not started yet. It needs a database, and the steps are in the project's readme.",
    noRuns: "The log is ready. It starts after the next market close.",
    noTrades: "No setups have triggered since the log started. New ones appear here after the close.",
    since: (start, last, sessions) => `Started ${start}. Last checked at the ${last} close. ${sessions} market ${sessions === 1 ? "day" : "days"} so far.`,
    behind: "The daily check has missed at least one market day. It catches up on prices at its next run, but option quotes from missed days are gone.",
    wholeDayMissed: (date) => `${date} was never checked and cannot be recovered.`,
    symbolsMissed: (date, symbols) => `Not checked on ${date} because prices were unavailable: ${symbols}.`,
    liveTitle: "Open trades",
    endedTitle: "Finished trades",
    columns: { stock: "Stock", result: "Result", holding: "Just holding", bought: "Bought at", plan: "Plan", option: "Option" },
    planValue: (limit, stop, target) => `Buy up to ${limit}, stop ${stop}, target ${target}`,
    sellBy: (date) => `Sell by ${date}`,
    signalOn: (date) => `Triggered ${date}`,
    statuses: { waiting: "Buys at the next open", open: "Open", skipped: "Not bought", finished: "Finished", unresolved: "No result" },
    reasons: {
      stop: "Hit the stop",
      target: "Hit the target",
      time: "Sold on day 10",
      above_limit: "Opened above the buy limit",
      below_stop: "Opened at or below the stop",
      prices_missing: "Prices were missing, so the ending is unknown",
      rules_changed: "The rules changed while it was open",
    },
    dayOf: (day, total) => `day ${day} of ${total}`,
    soFar: "so far",
    noneYet: "None right now.",
    holdingPending: "Needs 20 market days of log",
    optionQuote: (date, bid, ask) => `${date}: bid ${bid}, ask ${ask}`,
    optionResult: (percent) => `${percent} on real quotes`,
    optionNoResult: "No result: a real quote is missing",
    optionNone: "No usable quote when it triggered",
    late: "Recorded late from daily prices, because that evening's check was missed. Its option quote was not recoverable.",
    earningsUnknown: "The earnings date was not available when this was recorded.",
    missingDay: (date) => `No price for ${date}, so the trade cannot be followed past it yet.`,
    split: "The stock split after the setup. Prices here are from before the split.",
    oldRules: (version) => `Older rules (version ${version}), not in the totals`,
    why: "Why it triggered",
    showAll: (count) => `Show all ${count}`,
    summaryTitle: "Is it working?",
    summaryIntro: "The number that matters is the gain beyond just holding the same stock, live next to the backtest.",
    tooEarly: "Too early to judge",
    progress: (finished, neededTrades, sessions, neededSessions) =>
      `${finished} of ${neededTrades} finished trades and ${sessions} of ${neededSessions} market days needed before a total means anything.`,
    skipped: (count) => `${count} not bought because the open was outside the plan.`,
    live: "Live log",
    backtest: "Backtest",
    backtestOption: "Option in the backtest (estimate)",
    liveOption: "Option, real quotes",
    liveOptionNote: (count) => `${count} trades with both quotes`,
    agrees: "The backtest figure is inside the live range, so the two agree so far.",
    disagrees: "The backtest figure is outside the live range, so live results do not match it.",
    range: (low, high) => `likely ${low} to ${high}`,
    trades: (count) => `${count} trades`,
    notes:
      "Results include a small trading cost and leave out dividends. Just holding is the stock's own average daily gain since the log started, over the same number of days, so it shifts a little as the log grows. Option results buy at the real ask on the evening a setup appears and sell at the real bid on the evening it ends. Real fills happen at other moments and would differ. A few weeks show only one kind of market.",
  },
  es: {
    title: "Registro de operaciones en papel",
    intro:
      "Cada oportunidad nueva se anota después del cierre, antes de saber cómo termina, y se sigue hasta su stop, su objetivo o su fecha límite de venta. No se usa dinero real.",
    loading: "Cargando el registro...",
    loadError: "No se pudo cargar el registro.",
    retry: "Intentar de nuevo",
    notSetUp: "El registro todavía no ha empezado. Necesita una base de datos y los pasos están en el readme del proyecto.",
    noRuns: "El registro está listo. Empieza después del próximo cierre del mercado.",
    noTrades: "Ninguna estrategia se ha activado desde que empezó el registro. Las nuevas aparecen aquí después del cierre.",
    since: (start, last, sessions) => `Empezó el ${start}. Última revisión al cierre del ${last}. ${sessions} ${sessions === 1 ? "día" : "días"} de mercado hasta ahora.`,
    behind: "La revisión diaria se saltó al menos un día de mercado. Recupera los precios en la próxima, pero las cotizaciones de opciones de esos días se perdieron.",
    wholeDayMissed: (date) => `El ${date} nunca se revisó y no se puede recuperar.`,
    symbolsMissed: (date, symbols) => `Sin revisar el ${date} porque no había precios: ${symbols}.`,
    liveTitle: "Operaciones abiertas",
    endedTitle: "Operaciones terminadas",
    columns: { stock: "Acción", result: "Resultado", holding: "Solo mantener", bought: "Compra", plan: "Plan", option: "Opción" },
    planValue: (limit, stop, target) => `Comprar hasta ${limit}, stop ${stop}, objetivo ${target}`,
    sellBy: (date) => `Vender a más tardar el ${date}`,
    signalOn: (date) => `Activada el ${date}`,
    statuses: { waiting: "Se compra en la próxima apertura", open: "Abierta", skipped: "No se compró", finished: "Terminada", unresolved: "Sin resultado" },
    reasons: {
      stop: "Tocó el stop",
      target: "Tocó el objetivo",
      time: "Vendida el día 10",
      above_limit: "Abrió por encima del límite de compra",
      below_stop: "Abrió en el stop o por debajo",
      prices_missing: "Faltaron precios, así que no se sabe cómo terminó",
      rules_changed: "Las reglas cambiaron mientras estaba abierta",
    },
    dayOf: (day, total) => `día ${day} de ${total}`,
    soFar: "hasta ahora",
    noneYet: "Ninguna por ahora.",
    holdingPending: "Necesita 20 días de mercado en el registro",
    optionQuote: (date, bid, ask) => `${date}: compra ${bid}, venta ${ask}`,
    optionResult: (percent) => `${percent} con cotizaciones reales`,
    optionNoResult: "Sin resultado: falta una cotización real",
    optionNone: "Sin cotización útil cuando se activó",
    late: "Anotada tarde con precios diarios, porque no hubo revisión esa noche. La cotización de la opción no se pudo recuperar.",
    earningsUnknown: "La fecha de resultados no estaba disponible al anotarla.",
    missingDay: (date) => `Falta el precio del ${date}, así que todavía no se puede seguir la operación más allá.`,
    split: "La acción se dividió después de activarse. Estos precios son de antes de la división.",
    oldRules: (version) => `Reglas anteriores (versión ${version}), fuera de los totales`,
    why: "Por qué se activó",
    showAll: (count) => `Mostrar las ${count}`,
    summaryTitle: "¿Está funcionando?",
    summaryIntro: "Lo que importa es la ganancia por encima de simplemente mantener la misma acción, en vivo junto a la prueba histórica.",
    tooEarly: "Demasiado pronto para juzgar",
    progress: (finished, neededTrades, sessions, neededSessions) =>
      `${finished} de ${neededTrades} operaciones terminadas y ${sessions} de ${neededSessions} días de mercado necesarios para que un total signifique algo.`,
    skipped: (count) => `${count} sin comprar porque la apertura quedó fuera del plan.`,
    live: "Registro en vivo",
    backtest: "Prueba histórica",
    backtestOption: "Opción en la prueba histórica (estimado)",
    liveOption: "Opción, cotizaciones reales",
    liveOptionNote: (count) => `${count} operaciones con ambas cotizaciones`,
    agrees: "La cifra histórica está dentro del rango en vivo, así que por ahora coinciden.",
    disagrees: "La cifra histórica está fuera del rango en vivo, así que los resultados en vivo no coinciden con ella.",
    range: (low, high) => `probable entre ${low} y ${high}`,
    trades: (count) => `${count} operaciones`,
    notes:
      "Los resultados incluyen un pequeño costo de operar y no cuentan dividendos. Solo mantener es la ganancia diaria promedio de la propia acción desde que empezó el registro, durante el mismo número de días, así que cambia un poco a medida que el registro crece. Los resultados de opciones compran al precio de venta real la noche en que se activa y venden al precio de compra real la noche en que termina. Las operaciones reales ocurren en otros momentos y serían distintas. Unas pocas semanas muestran un solo tipo de mercado.",
  },
};
