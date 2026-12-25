import type { OptionPricing, SwingCheck, SwingCheckId, SwingSetupId, SwingWarning, Verdict } from "@/lib/swing/types";

export type Locale = "en" | "es";

export function formatPrice(value: number): string {
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDollars(value: number): string {
  return `$${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

export function formatPercent(value: number, decimals = 1): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(decimals)}%`;
}

export function formatDate(dateKey: string, locale: Locale, options = { weekday: true }): string {
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString(locale === "es" ? "es" : "en-US", {
    timeZone: "UTC",
    weekday: options.weekday ? "short" : undefined,
    month: "short",
    day: "numeric",
  });
}

interface SwingCopy {
  title: string;
  intro: string;
  loading: string;
  loadError: string;
  retry: string;
  newSetups: string;
  none: (date: string, count: number) => string;
  failed: (symbols: string) => string;
  signalFrom: (date: string) => string;
  buy: string;
  buyValue: (price: string) => string;
  stop: string;
  target: string;
  sellBy: string;
  shares: (percent: string) => string;
  optionTitle: string;
  optionName: (date: string, strike: string) => string;
  optionCost: (price: string, total: string) => string;
  optionOutcome: (gain: string, loss: string) => string;
  optionBreakeven: (price: string) => string;
  delta: string;
  deltaNote: string;
  theta: string;
  thetaNote: (percent: string) => string;
  pricing: string;
  pricingLabels: Record<OptionPricing, string>;
  pricingNote: (ratio: string) => string;
  earnings: (date: string) => string;
  why: string;
  openTitle: string;
  openIntro: string;
  columns: { stock: string; setup: string; bought: string; now: string; stop: string; target: string; sellBy: string };
  dayOf: (day: number, total: number) => string;
  recordsTitle: string;
  recordsIntro: string;
  record: (signals: string, from: string, to: string) => string;
  recordWins: string;
  recordEdge: string;
  recordOption: string;
  recordRange: (low: string, high: string) => string;
  noRecord: string;
  hourlyRecord: (signals: string, edge: string, low: string, high: string) => string;
  disclaimer: string;
  verdicts: Record<Verdict, string>;
  setups: Record<SwingSetupId, { name: string; rule: string }>;
  checks: Record<SwingCheckId, (value: string) => string>;
  warnings: Record<SwingWarning, string>;
}

export function describeCheck(check: SwingCheck, locale: Locale): string {
  const isPrice = check.id === "above_200" || check.id === "rising_trend" || check.id === "held_gains";
  return SWING_COPY[locale].checks[check.id](isPrice ? formatPrice(check.value) : check.value.toFixed(1));
}

export const SWING_COPY: Record<Locale, SwingCopy> = {
  en: {
    title: "Swing setups",
    intro:
      "Checked on daily candles after each close. Every trade has a buy limit, a stop, a target and a sell-by date, and lasts 10 trading days at most.",
    loading: "Checking the watchlist...",
    loadError: "Could not load swing setups.",
    retry: "Try again",
    newSetups: "New setups",
    none: (date, count) => `No new setups at the ${date} close across ${count} stocks. Doing nothing is a valid plan.`,
    failed: (symbols) => `Could not check: ${symbols}.`,
    signalFrom: (date) => `Triggered at the ${date} close`,
    buy: "Buy next open",
    buyValue: (price) => `up to ${price}`,
    stop: "Stop",
    target: "Target",
    sellBy: "Sell by",
    shares: (percent) => `${percent} on shares`,
    optionTitle: "Option version",
    optionName: (date, strike) => `${date} ${strike} call`,
    optionCost: (price, total) => `About ${price} a share, ${total} per contract. That is the most you can lose.`,
    optionOutcome: (gain, loss) => `Estimated a week in: +${gain} at the target, −${loss} at the stop.`,
    optionBreakeven: (price) => `Breaks even at ${price} if held to expiration.`,
    delta: "Delta",
    deltaNote: "per $1 the stock rises",
    theta: "Theta",
    thetaNote: (percent) => `per day, ${percent} of the cost`,
    pricing: "Option price",
    pricingLabels: { cheap: "Cheap", normal: "Normal", expensive: "Expensive" },
    pricingNote: (ratio) => `prices in ${ratio}× the stock's usual movement`,
    earnings: (date) => `Next earnings: ${date}`,
    why: "Why it triggered",
    openTitle: "Still running",
    openIntro: "Setups from earlier days that have not hit a stop, a target or the sell-by date.",
    columns: { stock: "Stock", setup: "Setup", bought: "Bought at", now: "Last close", stop: "Stop", target: "Target", sellBy: "Sell by" },
    dayOf: (day, total) => `day ${day} of ${total}`,
    recordsTitle: "Track record",
    recordsIntro:
      "Each setup replayed on past prices with the same buy, stop, target and sell-by rules. The number that matters is the gain beyond just holding the same stock.",
    record: (signals, from, to) => `${signals} trades, ${from} to ${to}`,
    recordWins: "Trades that made money",
    recordEdge: "Beyond just holding",
    recordOption: "Option version (estimate)",
    recordRange: (low, high) => `likely ${low} to ${high}`,
    noRecord: "No past trades to measure.",
    hourlyRecord: (signals, edge, low, high) =>
      `${signals} past signals. 10 trading days later: ${edge} versus just holding (likely ${low} to ${high}).`,
    disclaimer:
      "For education and paper trading, not financial advice. Past results use today's well-known stocks, which flatters them, and option results are modelled rather than real past prices.",
    verdicts: {
      edge: "Strong evidence",
      promising: "Promising, not proven",
      unproven: "No proven edge",
      loses: "Worse than holding",
      too_few: "Too few trades to judge",
    },
    setups: {
      trend_dip: {
        name: "Dip in an uptrend",
        rule: "A stock in a long-term uptrend has a sharp two-day drop.",
      },
      big_gap_up: {
        name: "Big gap up",
        rule: "A stock opens far above the last close on heavy volume and keeps rising that day. Often follows earnings or news.",
      },
    },
    checks: {
      above_200: (value) => `Price is above its 200-day average (${value})`,
      rising_trend: (value) => `The 50-day average (${value}) is above the 200-day`,
      sharp_dip: (value) => `Two-day RSI is ${value}, below 10`,
      big_gap: (value) => `Opened ${value} times its normal daily range higher`,
      held_gains: (value) => `Closed above its open (${value})`,
      heavy_volume: (value) => `Traded ${value} times its usual volume`,
    },
    warnings: {
      earnings_before_exit: "Earnings land before the sell-by date. The price can jump past your stop, and options usually lose value right after.",
      expensive_options: "Options are expensive right now compared with how much this stock usually moves.",
      wide_spread: "Wide gap between the buy and sell price. Use a limit order.",
      thin_options: "Few open contracts, so it may be hard to sell.",
      no_option_quote: "No usable option quote right now. Check again while the market is open.",
    },
  },
  es: {
    title: "Oportunidades swing",
    intro:
      "Se revisan con velas diarias después de cada cierre. Cada operación tiene un límite de compra, un stop, un objetivo y una fecha límite de venta, y dura como máximo 10 días de mercado.",
    loading: "Revisando la lista...",
    loadError: "No se pudieron cargar las oportunidades.",
    retry: "Intentar de nuevo",
    newSetups: "Nuevas oportunidades",
    none: (date, count) => `Sin oportunidades nuevas al cierre del ${date} en ${count} acciones. No hacer nada también es un plan válido.`,
    failed: (symbols) => `No se pudo revisar: ${symbols}.`,
    signalFrom: (date) => `Activada al cierre del ${date}`,
    buy: "Comprar en la próxima apertura",
    buyValue: (price) => `hasta ${price}`,
    stop: "Stop",
    target: "Objetivo",
    sellBy: "Vender a más tardar el",
    shares: (percent) => `${percent} en acciones`,
    optionTitle: "Versión con opciones",
    optionName: (date, strike) => `CALL ${strike}, vence ${date}`,
    optionCost: (price, total) => `Unos ${price} por acción, ${total} por contrato. Eso es lo máximo que puedes perder.`,
    optionOutcome: (gain, loss) => `Estimado tras una semana: +${gain} en el objetivo, −${loss} en el stop.`,
    optionBreakeven: (price) => `Queda en cero en ${price} si se mantiene hasta el vencimiento.`,
    delta: "Delta",
    deltaNote: "por cada $1 que sube la acción",
    theta: "Theta",
    thetaNote: (percent) => `por día, ${percent} del costo`,
    pricing: "Precio de la opción",
    pricingLabels: { cheap: "Barata", normal: "Normal", expensive: "Cara" },
    pricingNote: (ratio) => `descuenta ${ratio}× el movimiento habitual de la acción`,
    earnings: (date) => `Próximos resultados: ${date}`,
    why: "Por qué se activó",
    openTitle: "Todavía en curso",
    openIntro: "Oportunidades de días anteriores que no han tocado el stop, el objetivo ni la fecha límite de venta.",
    columns: { stock: "Acción", setup: "Estrategia", bought: "Compra", now: "Último cierre", stop: "Stop", target: "Objetivo", sellBy: "Vender a más tardar el" },
    dayOf: (day, total) => `día ${day} de ${total}`,
    recordsTitle: "Historial",
    recordsIntro:
      "Cada estrategia repetida sobre precios pasados con las mismas reglas de compra, stop, objetivo y fecha límite. Lo que importa es la ganancia por encima de simplemente mantener la misma acción.",
    record: (signals, from, to) => `${signals} operaciones, de ${from} a ${to}`,
    recordWins: "Operaciones con ganancia",
    recordEdge: "Por encima de mantener",
    recordOption: "Versión con opciones (estimado)",
    recordRange: (low, high) => `probable entre ${low} y ${high}`,
    noRecord: "No hay operaciones pasadas para medir.",
    hourlyRecord: (signals, edge, low, high) =>
      `${signals} señales pasadas. 10 días de mercado después: ${edge} frente a simplemente mantener (probable entre ${low} y ${high}).`,
    disclaimer:
      "Para educación y práctica en papel, no es asesoría financiera. Los resultados pasados usan acciones hoy muy conocidas, lo que los favorece, y los de opciones son estimados, no precios reales del pasado.",
    verdicts: {
      edge: "Evidencia fuerte",
      promising: "Prometedora, no comprobada",
      unproven: "Sin ventaja comprobada",
      loses: "Peor que mantener",
      too_few: "Muy pocas operaciones para juzgar",
    },
    setups: {
      trend_dip: {
        name: "Caída en tendencia alcista",
        rule: "Una acción en tendencia alcista de largo plazo cae con fuerza en dos días.",
      },
      big_gap_up: {
        name: "Gran gap al alza",
        rule: "Una acción abre muy por encima del último cierre con mucho volumen y sigue subiendo ese día. Suele ocurrir tras resultados o noticias.",
      },
    },
    checks: {
      above_200: (value) => `El precio está sobre su promedio de 200 días (${value})`,
      rising_trend: (value) => `El promedio de 50 días (${value}) está sobre el de 200`,
      sharp_dip: (value) => `El RSI de dos días es ${value}, menor que 10`,
      big_gap: (value) => `Abrió ${value} veces su rango diario normal más arriba`,
      held_gains: (value) => `Cerró por encima de su apertura (${value})`,
      heavy_volume: (value) => `Negoció ${value} veces su volumen habitual`,
    },
    warnings: {
      earnings_before_exit: "Hay resultados antes de la fecha límite de venta. El precio puede saltarse tu stop y las opciones suelen perder valor justo después.",
      expensive_options: "Las opciones están caras ahora comparadas con lo que suele moverse esta acción.",
      wide_spread: "Mucha diferencia entre el precio de compra y el de venta. Usa una orden límite.",
      thin_options: "Pocos contratos abiertos; puede ser difícil vender.",
      no_option_quote: "No hay cotización de opciones útil ahora. Revisa de nuevo con el mercado abierto.",
    },
  },
};
