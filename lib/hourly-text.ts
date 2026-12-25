import type { Locale } from "@/lib/swing/copy";

const TRANSLATIONS: Record<string, string> = {
  "Educational use only. This app summarizes a rule-based interpretation of the Cardona guide and is not financial advice.":
    "Solo para uso educativo. Esta app resume una interpretación basada en reglas de la guía de Cardona y no constituye asesoría financiera.",
  "Bullish MA stack": "Orden alcista de medias móviles",
  "20 > 40 > 100 > 200 on the latest hourly candle.":
    "20 > 40 > 100 > 200 en la vela horaria más reciente.",
  "Hourly moving averages are not in the required bullish order.":
    "Las medias móviles horarias no están en el orden alcista requerido.",
  "Near PM40": "Cerca del PM40",
  "Price is still in the guide's cheap zone near the 40-hour average.":
    "El precio sigue en la zona barata de la guía, cerca del promedio móvil de 40 horas.",
  "Price is too far from the 40-hour average.":
    "El precio está demasiado lejos del promedio móvil de 40 horas.",
  "Breakout candle": "Vela de ruptura",
  "A green candle broke the local descending line.":
    "Una vela verde rompió la línea bajista local.",
  "No confirmed bullish break of the local descending line.":
    "No hay una ruptura alcista confirmada de la línea bajista local.",
  "After 11 AM": "Después de las 11 AM",
  "The latest execution candle is after 11:00 AM New York time.":
    "La última vela de ejecución es después de las 11:00 AM hora de Nueva York.",
  "The latest candle is before the guide's preferred execution time.":
    "La última vela está antes del horario preferido por la guía.",
  "Descending channel exists": "Existe un canal bajista",
  "Recent hourly highs form a downward ceiling.":
    "Los máximos horarios recientes forman un techo descendente.",
  "No clear descending channel was detected.":
    "No se detectó un canal bajista claro.",
  "Stayed below ceiling before breakout":
    "Se mantuvo debajo del techo antes de la ruptura",
  "Price was already trading into the ceiling before the breakout candle.":
    "El precio ya estaba tocando el techo antes de la vela de ruptura.",
  "Recent candles respected the channel ceiling before the breakout.":
    "Las velas recientes respetaron el techo del canal antes de la ruptura.",
  "Green breakout candle": "Vela verde de ruptura",
  "The latest candle closes above the channel ceiling.":
    "La última vela cierra por encima del techo del canal.",
  "The latest candle has not confirmed a bullish break above the channel.":
    "La última vela no ha confirmado una ruptura alcista por encima del canal.",
  "Breakout timing is after 11:00 AM New York time.":
    "El momento de la ruptura es después de las 11:00 AM hora de Nueva York.",
  "The latest candle is earlier than the preferred execution window.":
    "La última vela es anterior a la ventana de ejecución preferida.",
  "Drop size qualifies": "La magnitud de la caída califica",
  "Hammer confirmation for strong drops":
    "Confirmación de martillo para caídas fuertes",
  "Strong-drop hammer confirmation rule is satisfied.":
    "Se cumple la regla de confirmación con vela martillo para caída fuerte.",
  "A strong drop was detected, but no hammer candle appeared before the breakout.":
    "Se detectó una caída fuerte, pero no apareció una vela martillo antes de la ruptura.",
  "Execution timing is after 11:00 AM New York time.":
    "El momento de ejecución es después de las 11:00 AM hora de Nueva York.",
  "The candidate candle is earlier than the guide's preferred execution window.":
    "La vela candidata es anterior a la ventana de ejecución preferida por la guía.",
  "Daily strong floor present": "Hay piso fuerte en diario",
  "Price is near strong floor": "El precio está cerca del piso fuerte",
  "Hourly breakout with green candle": "Ruptura horaria con vela verde",
  "Hourly price broke the local downtrend.":
    "El precio por hora rompió la tendencia bajista local.",
  "No hourly break of the local downtrend is visible.":
    "No se ve una ruptura horaria de la tendencia bajista local.",
  "Volume expansion": "Expansión de volumen",
  "Latest hourly volume is above the elevated threshold.":
    "El volumen horario más reciente está por encima del umbral elevado.",
  "Breakout volume is not strong enough.":
    "El volumen de la ruptura no es lo suficientemente fuerte.",
  "Prior daily decline": "Caída diaria previa",
  "Near daily strong floor": "Cerca del piso fuerte diario",
  "First hourly candle is green": "La primera vela horaria es verde",
  "The opening hourly candle is bullish.":
    "La vela horaria de apertura es alcista.",
  "The opening hourly candle is not green.":
    "La vela horaria de apertura no es verde.",
  "Visible gap up": "Gap alcista visible",
  "Volume spike": "Pico de volumen",
  "Gap floor held": "El piso del gap se mantiene",
  "The first-hour low has held through the session.":
    "El mínimo de la primera hora se ha mantenido durante la sesión.",
  "The first-hour low has been broken, invalidating the gap setup.":
    "El mínimo de la primera hora fue roto, invalidando la estrategia de gap.",
  "Latest market context is after 11 AM":
    "El contexto actual del mercado es después de las 11 AM",
  "The current session has advanced past the post-11 AM decision window.":
    "La sesión actual ya avanzó más allá de la ventana de decisión posterior a las 11 AM.",
  "The current session is still too early for the final decision framing.":
    "La sesión actual todavía es demasiado temprana para la decisión final.",
  "PM40 zone": "Zona PM40",
  "Break line": "Línea de ruptura",
  "Latest candle": "Última vela",
  "Channel ceiling": "Techo del canal",
  "Breakout check": "Revisión de ruptura",
  "Recovery line": "Línea de recuperación",
  "Drop start": "Inicio de la caída",
  "Daily support": "Soporte diario",
  "Hourly break line": "Línea de ruptura horaria",
  "Daily floor": "Piso diario",
  "First candle low": "Mínimo de la primera vela",
  "Gap open": "Apertura del gap",
  "Recent swing low": "Mínimo reciente",
  "Bearish MA stack":
    "Orden bajista de medias móviles",
  "20 < 40 < 100 on the latest hourly candle.":
    "20 < 40 < 100 en la vela horaria más reciente.",
  "Hourly moving averages are not in the required bearish order.":
    "Las medias móviles horarias no están en el orden bajista requerido.",
  "Expensive zone / bounce fail":
    "Zona cara / rebote fallido",
  "Price is near or above PM40, indicating a failed bounce attempt.":
    "El precio está cerca o por encima del PM40, señal de un rebote fallido.",
  "Price is not high enough to be considered a rejection zone.":
    "El precio no está lo bastante alto para considerarse zona de rechazo.",
  "Ascending line broken":
    "Línea alcista rota",
  "The 10am red candle broke the recent ascending support line.":
    "La vela roja de las 10 AM rompió la línea de soporte alcista reciente.",
  "No confirmed bearish break of the local ascending line.":
    "No hay una ruptura bajista confirmada de la línea alcista local.",
  "10 AM candle is red":
    "La vela de las 10 AM es roja",
  "The 10 AM hourly candle closed strong red.":
    "La vela horaria de las 10 AM cerró en rojo fuerte.",
  "The latest candle is not a strong red 10 AM candle.":
    "La última vela no es una vela roja fuerte de las 10 AM.",
  "Elevated volume":
    "Volumen elevado",
  "Volume is above average.":
    "El volumen está por encima del promedio.",
  "Volume is not above average.":
    "El volumen no está por encima del promedio.",
  "The 10 AM candle rejected resistance and broke the local ascending support with high volume.":
    "La vela de las 10 AM rechazó la resistencia y rompió el soporte alcista local con volumen alto.",
  "The 10 AM first red candle setup is incomplete or missing key rejection signs.":
    "La estrategia de la primera vela roja de las 10 AM está incompleta o le faltan señales clave de rechazo.",
  "In expensive zone (channel ceiling)":
    "En zona cara (techo del canal)",
  "Price is near the top of the descending channel.":
    "El precio está cerca del techo del canal bajista.",
  "Price is not near the channel's ceiling.":
    "El precio no está cerca del techo del canal.",
  "Bounce attempt erased (Engulfing)":
    "Rebote anulado (envolvente)",
  "A bearish engulfing pattern erased the previous green bounce.":
    "Un patrón envolvente bajista anuló el rebote verde anterior.",
  "No bearish engulfing pattern observed on the latest candles.":
    "No se observa un patrón envolvente bajista en las últimas velas.",
  "Ascending floor broken":
    "Piso alcista roto",
  "The red candle broke the local ascending support line.":
    "La vela roja rompió la línea de soporte alcista local.",
  "The red candle has not broken the recent ascending support line.":
    "La vela roja no ha roto la línea de soporte alcista reciente.",
  "Price hit the descending channel ceiling, formed a bearish engulfing, and broke the ascending floor.":
    "El precio tocó el techo del canal bajista, formó una envolvente bajista y rompió el piso alcista.",
  "The canal bajista setup is incomplete (missing channel, engulfing, or support break).":
    "La estrategia de canal bajista está incompleta (falta el canal, la envolvente o la ruptura del soporte).",
  "There is no channel ceiling to respect.":
    "No hay un techo de canal que respetar.",
  "Support break line":
    "Línea de ruptura del soporte",
  "10am candle":
    "Vela de las 10 AM",
  "Engulfing candle":
    "Vela envolvente",
  "Ignored the hourly candle that is still forming; rules use the last closed candle.":
    "Se ignoró la vela horaria que aún se está formando; las reglas usan la última vela cerrada.",
  "Too many analysis requests. Please try again shortly.": "Demasiadas consultas. Intenta de nuevo en un momento.",
  "Too many watchlist requests. Please try again shortly.": "Demasiadas consultas. Intenta de nuevo en un momento.",
  "Unable to load watchlist data right now.": "No se pudieron cargar los datos ahora.",
  "Unable to analyze this symbol right now.": "No se pudo analizar este símbolo ahora.",
  "Ticker must be 1-10 characters and use only letters, numbers, dots, or hyphens.":
    "El ticker debe tener de 1 a 10 caracteres y usar solo letras, números, puntos o guiones.",
};

/** The strategy engine writes English; this turns its sentences into Spanish. */
export function translateDynamic(text: string, locale: Locale) {
  if (locale === "en") {
    return text;
  }

  const exact = TRANSLATIONS[text];
  if (exact) {
    return exact;
  }

  let translated = text;
  translated = translated.replace(
    /^No market data found for (.+)\. Check the ticker\.$/,
    "No hay datos de mercado para $1. Revisa el ticker.",
  );
  translated = translated.replace(
    /^Not enough market data is available for (.+)\.$/,
    "No hay suficientes datos de mercado para $1.",
  );
  translated = translated.replace(
    /^Recent decline is only ([\d.]+) points\.$/,
    "La caída reciente es de solo $1 puntos.",
  );
  translated = translated.replace(
    /^(Strong|Regular) decline detected at ([\d.]+) points\.$/,
    (_, kind: string, points: string) =>
      `${kind === "Strong" ? "Caída fuerte" : "Caída regular"} detectada de ${points} puntos.`,
  );
  translated = translated.replace(
    /^Daily support near ([\d.]+) has at least (\d+) touches\.$/,
    "El soporte diario cerca de $1 tiene al menos $2 toques.",
  );
  translated = translated.replace(
    /^The daily chart does not show enough touches near MA100\/MA200 to count as a strong floor\.$/,
    "El gráfico diario no muestra suficientes toques cerca de MA100/MA200 para contar como piso fuerte.",
  );
  translated = translated.replace(
    /^Daily closing price is still near the identified support floor\.$/,
    "El cierre diario sigue cerca del piso de soporte identificado.",
  );
  translated = translated.replace(
    /^Price is not close enough to the support floor\.$/,
    "El precio no está lo suficientemente cerca del piso de soporte.",
  );
  translated = translated.replace(
    /^Daily context shows a meaningful preceding decline\.$/,
    "El contexto diario muestra una caída previa importante.",
  );
  translated = translated.replace(
    /^Daily context does not show a strong enough prior decline\.$/,
    "El contexto diario no muestra una caída previa suficientemente fuerte.",
  );
  translated = translated.replace(
    /^Price is sitting near the daily support floor\.$/,
    "El precio está cerca del piso de soporte diario.",
  );
  translated = translated.replace(
    /^Price is not close enough to the daily strong floor\.$/,
    "El precio no está lo suficientemente cerca del piso fuerte diario.",
  );
  translated = translated.replace(
    /^The session opened above the prior close with a measurable gap\.$/,
    "La sesión abrió por encima del cierre previo con un gap medible.",
  );
  translated = translated.replace(
    /^No measurable bullish gap is present at the session open\.$/,
    "No hay un gap alcista medible en la apertura de la sesión.",
  );
  translated = translated.replace(
    /^Opening volume clears the strategy's elevated threshold\.$/,
    "El volumen de apertura supera el umbral elevado de la estrategia.",
  );
  translated = translated.replace(
    /^Opening volume is below the strategy threshold\.$/,
    "El volumen de apertura está por debajo del umbral de la estrategia.",
  );
  translated = translated.replace(
    /^Removed (\d+) candles that looked like bad data \(a stray spike the next candle undid\)\.$/,
    "Se quitaron $1 velas que parecían datos erróneos (un salto suelto que la siguiente vela deshizo).",
  );
  translated = translated.replace(
    /^Removed (\d+) extended-hours candles from intraday data\.$/,
    "Se quitaron $1 velas fuera del horario regular.",
  );
  translated = translated.replace(
    /^No strategy is fully confirmed right now\. Closest setup: (.+)\.$/,
    "Ninguna estrategia está totalmente confirmada ahora. Configuración más cercana: $1.",
  );
  translated = translated.replace(
    /^(.+): (.+)$/,
    (_, strategy: string, summary: string) =>
      `${strategy}: ${translateDynamic(summary, locale)}`,
  );
  translated = translated.replace(
    /^Hourly structure is bullish, price is near PM40, and the latest candle confirms a post-11 AM breakout\.$/,
    "La estructura horaria es alcista, el precio está cerca del PM40 y la última vela confirma una ruptura después de las 11 AM.",
  );
  translated = translated.replace(
    /^The PM40 setup is incomplete because one or more structural conditions are missing\.$/,
    "La estrategia PM40 está incompleta porque falta una o más condiciones estructurales.",
  );
  translated = translated.replace(
    /^A descending hourly channel resolved with a post-11 AM green breakout\.$/,
    "Un canal bajista horario se resolvió con una ruptura verde después de las 11 AM.",
  );
  translated = translated.replace(
    /^The bearish channel setup is incomplete or still trading inside the channel\.$/,
    "La estrategia de canal bajista está incompleta o sigue cotizando dentro del canal.",
  );
  translated = translated.replace(
    /^A (strong|regular) pullback recovered with the required breakout candle\.$/,
    (_, kind: string) =>
      `Un retroceso ${kind === "strong" ? "fuerte" : "regular"} se recuperó con la vela de ruptura requerida.`,
  );
  translated = translated.replace(
    /^The drop-and-reversal setup lacks enough downside magnitude or a confirmed breakout sequence\.$/,
    "La estrategia de caída y reversión no tiene suficiente magnitud bajista o una secuencia de ruptura confirmada.",
  );
  translated = translated.replace(
    /^Daily support and hourly breakout align for the strong-floor setup\.$/,
    "El soporte diario y la ruptura horaria se alinean para la estrategia de piso fuerte.",
  );
  translated = translated.replace(
    /^The strong-floor setup is missing support confirmation, breakout confirmation, or the required volume expansion\.$/,
    "A la estrategia de piso fuerte le falta confirmación de soporte, confirmación de ruptura o la expansión de volumen requerida.",
  );
  translated = translated.replace(
    /^The latest session opened with a validated green gap from strong daily support\.$/,
    "La sesión más reciente abrió con un gap verde validado desde un soporte diario fuerte.",
  );
  translated = translated.replace(
    /^The first-gap setup is incomplete because the context, gap, or floor-hold conditions are not all aligned\.$/,
    "La estrategia del primer gap está incompleta porque el contexto, el gap o las condiciones del piso no están completamente alineados.",
  );

  return translated;
}
