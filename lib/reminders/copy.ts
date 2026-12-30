import type { ExitReason } from "@/lib/swing/types";
import type { Locale } from "@/lib/swing/copy";

interface ReminderCopy {
  subjectNew: (symbols: string) => string;
  subjectEnded: (count: number) => string;
  setup: (name: string, symbol: string) => string;
  due: (symbol: string, date: string) => string;
  ended: Record<ExitReason, (symbol: string) => string>;
  lost: (symbol: string) => string;
  buyOn: (date: string) => string;
  progress: (entry: string, close: string, percent: string) => string;
  result: (date: string, entry: string, exit: string, percent: string) => string;
  ifHeld: string;
  ifHeldLost: (stop: string, target: string, date: string) => string;
  headlines: string;
  open: string;
}

export const REMINDER_COPY: Record<Locale, ReminderCopy> = {
  en: {
    subjectNew: (symbols) => `New setup: ${symbols}`,
    subjectEnded: (count) => `${count} trades ended`,
    setup: (name, symbol) => (name === symbol ? `New setup: ${symbol}` : `New setup: ${name} (${symbol})`),
    due: (symbol, date) => `Sell ${symbol} by ${date}`,
    ended: {
      stop: (symbol) => `${symbol} hit its stop`,
      target: (symbol) => `${symbol} hit its target`,
      time: (symbol) => `${symbol} reached its sell-by date`,
    },
    lost: (symbol) => `${symbol} is no longer being followed`,
    buyOn: (date) => `Buy at the open on ${date}`,
    progress: (entry, close, percent) => `Bought at ${entry}, last close ${close} (${percent}).`,
    result: (date, entry, exit, percent) => `Bought at ${entry}, sold at ${exit} on ${date} (${percent}).`,
    ifHeld: "If you bought it and still hold it, the plan says to be out by now.",
    ifHeldLost: (stop, target, date) => `If you bought it, the plan still stands: stop ${stop}, target ${target}, sell by ${date}.`,
    headlines: "Recent headlines",
    open: "Open the calendar",
  },
  es: {
    subjectNew: (symbols) => `Nueva oportunidad: ${symbols}`,
    subjectEnded: (count) => `${count} operaciones terminadas`,
    setup: (name, symbol) => (name === symbol ? `Nueva oportunidad: ${symbol}` : `Nueva oportunidad: ${name} (${symbol})`),
    due: (symbol, date) => `Vender ${symbol} a más tardar el ${date}`,
    ended: {
      stop: (symbol) => `${symbol} tocó su stop`,
      target: (symbol) => `${symbol} tocó su objetivo`,
      time: (symbol) => `${symbol} llegó a su fecha límite de venta`,
    },
    lost: (symbol) => `${symbol} ya no se puede seguir`,
    buyOn: (date) => `Comprar en la apertura del ${date}`,
    progress: (entry, close, percent) => `Compra a ${entry}, último cierre ${close} (${percent}).`,
    result: (date, entry, exit, percent) => `Compra a ${entry}, venta a ${exit} el ${date} (${percent}).`,
    ifHeld: "Si la compraste y todavía la tienes, el plan dice que ya deberías haber salido.",
    ifHeldLost: (stop, target, date) => `Si la compraste, el plan sigue igual: stop ${stop}, objetivo ${target}, vender a más tardar el ${date}.`,
    headlines: "Titulares recientes (en inglés)",
    open: "Abrir el calendario",
  },
};
