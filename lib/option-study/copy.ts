import type { Locale } from "@/lib/swing/copy";

interface OptionStudyCopy {
  title: string;
  intro: string;
  untested: string;
  loadError: string;
  retry: string;
  notSetUp: string;
  waiting: string;
  daysRecorded: string;
  missedDays: (count: number) => string;
  lastRecorded: string;
  readyOn: string;
  readyNote: string;
  ready: string;
  stalled: string;
  incomplete: (symbols: string) => string;
}

export const OPTION_STUDY_COPY: Record<Locale, OptionStudyCopy> = {
  en: {
    title: "Do cheap options really help?",
    intro:
      "The Cheap, Normal and Expensive labels on the calendar's options have not been tested. Past option prices are not free, so the plan is to save real ones each market day and find out. Until then, do not choose a trade because of the label.",
    untested: "The cheap or expensive label is not tested yet.",
    loadError: "Could not load the progress of this test.",
    retry: "Try again",
    notSetUp: "Not recording yet: the database is not connected.",
    waiting: "Ready to record. The first prices will be saved on the next market day.",
    daysRecorded: "Market days saved",
    missedDays: (count) => (count === 1 ? "1 day missed" : `${count} days missed`),
    lastRecorded: "Last saved",
    readyOn: "First answer possible",
    readyNote: "at the earliest; a small effect takes longer",
    ready: "There may be enough data now. The answer comes from running the study, not from this page.",
    stalled: "No prices have been saved for several market days. The recorder may have stopped.",
    incomplete: (symbols) => `Some prices were missing on the last day: ${symbols}.`,
  },
  es: {
    title: "¿De verdad ayudan las opciones baratas?",
    intro:
      "Las etiquetas Barata, Normal y Cara de las opciones del calendario no están comprobadas. Los precios pasados de opciones no son gratis, así que el plan es guardar los reales cada día de mercado y averiguarlo. Hasta entonces, no elijas una operación por la etiqueta.",
    untested: "La etiqueta de barata o cara aún no está comprobada.",
    loadError: "No se pudo cargar el avance de esta prueba.",
    retry: "Intentar de nuevo",
    notSetUp: "Todavía no se guarda nada: la base de datos no está conectada.",
    waiting: "Listo para guardar. Los primeros precios se guardarán el próximo día de mercado.",
    daysRecorded: "Días de mercado guardados",
    missedDays: (count) => (count === 1 ? "1 día perdido" : `${count} días perdidos`),
    lastRecorded: "Último guardado",
    readyOn: "Primera respuesta posible",
    readyNote: "como muy pronto; un efecto pequeño tarda más",
    ready: "Puede que ya haya datos suficientes. La respuesta sale de ejecutar el estudio, no de esta página.",
    stalled: "No se han guardado precios en varios días de mercado. Puede que el registro se haya detenido.",
    incomplete: (symbols) => `Faltaron algunos precios el último día: ${symbols}.`,
  },
};
