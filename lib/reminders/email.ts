import { PAPER_COPY } from "@/lib/paper-trades/copy";
import type { StoredTrade } from "@/lib/paper-trades/store";
import { REMINDER_COPY } from "@/lib/reminders/copy";
import type { TradeEvent } from "@/lib/reminders/events";
import { addTradingDays } from "@/lib/swing/calendar";
import { formatDate, formatDollars, formatPercent, formatPrice, SWING_COPY, type Locale } from "@/lib/swing/copy";
import { SWING_RECORDS } from "@/lib/swing/records";
import type { ExitReason } from "@/lib/swing/types";
import { recordSentence, UI_COPY } from "@/lib/ui-copy";
import type { Headline } from "@/lib/yahoo";

/** What Yahoo says about the stocks in the email. Missing entries just leave those lines out. */
export interface StockNews {
  headlines: ReadonlyMap<string, Headline[]>;
  nextEarnings: ReadonlyMap<string, string>;
}

export interface Email {
  subject: string;
  text: string;
  html: string;
}

/** Each part is written once and turned into both the plain-text and the HTML version. */
type Block =
  | { type: "title" | "subtitle" | "text" | "muted" | "warning"; text: string }
  | { type: "facts"; rows: Array<{ label: string; value: string; note?: string }> }
  | { type: "link"; text: string; url: string }
  | { type: "links"; links: Array<{ text: string; url: string; note?: string }> };

function describeNew(trade: StoredTrade, locale: Locale): Block[] {
  const copy = REMINDER_COPY[locale];
  const swing = SWING_COPY[locale];
  const { plan, option } = trade;
  const record = SWING_RECORDS[trade.setupId];
  const move = (level: number) => swing.shares(formatPercent(100 * (level / plan.signalClose - 1)));
  const blocks: Block[] = [
    { type: "title", text: copy.setup(trade.displayName, trade.symbol) },
    {
      type: "text",
      text: record
        ? `${swing.setups[trade.setupId].name}. ${swing.verdicts[record.verdict]}. ${recordSentence(record, locale)}`
        : `${swing.setups[trade.setupId].name}. ${swing.noRecord}`,
    },
    {
      type: "facts",
      rows: [
        {
          label: copy.buyOn(formatDate(addTradingDays(trade.signalDate, 1), locale)),
          value: swing.buyValue(formatPrice(plan.maxEntry)),
          note: UI_COPY[locale].skipAbove,
        },
        { label: swing.stop, value: formatPrice(plan.stop), note: move(plan.stop) },
        { label: swing.target, value: formatPrice(plan.target), note: move(plan.target) },
        { label: swing.sellBy, value: formatDate(trade.exitDate, locale) },
      ],
    },
    ...trade.warnings.map((warning): Block => ({ type: "warning", text: swing.warnings[warning] })),
  ];
  if (!trade.earningsKnown) {
    blocks.push({ type: "warning", text: PAPER_COPY[locale].earningsUnknown });
  }
  if (option) {
    blocks.push(
      { type: "subtitle", text: `${trade.symbol} ${swing.optionName(formatDate(option.expiration, locale, { weekday: false }), `$${option.strike}`)}` },
      { type: "text", text: swing.optionCost(formatPrice(option.mid), formatDollars(option.costPerContract)) },
      { type: "text", text: swing.optionOutcome(formatDollars(option.profitAtTarget), formatDollars(option.lossAtStop)) },
      { type: "text", text: swing.optionBreakeven(formatPrice(option.breakeven)) },
    );
  }
  return blocks;
}

/** Logged prices are in signal-day terms. After a split, only today's scale matches what a broker shows. */
function todaysPrice(trade: StoredTrade) {
  return (value: number) => formatPrice(value * trade.priceFactor);
}

function describeDue(trade: StoredTrade, locale: Locale): Block[] {
  const price = todaysPrice(trade);
  const blocks: Block[] = [{ type: "title", text: REMINDER_COPY[locale].due(trade.symbol, formatDate(trade.exitDate, locale)) }];
  if (trade.entry !== null && trade.lastClose !== null && trade.returnPct !== null) {
    const text = REMINDER_COPY[locale].progress(price(trade.entry), price(trade.lastClose), formatPercent(trade.returnPct));
    blocks.push({ type: "text", text });
  }
  blocks.push({ type: "text", text: `${UI_COPY[locale].orEarlier(price(trade.plan.stop), price(trade.plan.target))}.` });
  return blocks;
}

function endedTitle(trade: StoredTrade, locale: Locale): string {
  const copy = REMINDER_COPY[locale];
  return trade.status === "finished" ? copy.ended[trade.reason as ExitReason](trade.symbol) : copy.lost(trade.symbol);
}

function describeEnded(trade: StoredTrade, locale: Locale): Block[] {
  const copy = REMINDER_COPY[locale];
  const price = todaysPrice(trade);
  const title: Block = { type: "title", text: endedTitle(trade, locale) };
  if (trade.status !== "finished" || trade.entry === null || trade.exitPrice === null || trade.returnPct === null || !trade.closedOn) {
    return [
      title,
      ...(trade.reason ? [{ type: "text" as const, text: `${PAPER_COPY[locale].reasons[trade.reason]}.` }] : []),
      { type: "text", text: copy.ifHeldLost(price(trade.plan.stop), price(trade.plan.target), formatDate(trade.exitDate, locale)) },
    ];
  }
  const percent = formatPercent(trade.returnPct);
  return [
    title,
    { type: "text", text: copy.result(formatDate(trade.closedOn, locale), price(trade.entry), price(trade.exitPrice), percent) },
    { type: "text", text: copy.ifHeld },
  ];
}

const DESCRIBE = { new: describeNew, due: describeDue, ended: describeEnded };

function describeNews({ kind, trade }: TradeEvent, news: StockNews, locale: Locale): Block[] {
  const blocks: Block[] = [];
  const earnings = news.nextEarnings.get(trade.symbol) ?? (kind === "new" ? trade.nextEarnings : null);
  // Earnings no longer matter once the trade is over.
  if (earnings && kind !== "ended") {
    blocks.push({ type: "text", text: `${SWING_COPY[locale].earnings(formatDate(earnings, locale))}.` });
  }
  const headlines = news.headlines.get(trade.symbol) ?? [];
  if (headlines.length > 0) {
    blocks.push(
      { type: "subtitle", text: REMINDER_COPY[locale].headlines },
      { type: "links", links: headlines.map(({ title, url, publisher }) => ({ text: title, url, note: publisher })) },
    );
  }
  return blocks;
}

function writeSubject(events: TradeEvent[], locale: Locale): string {
  const copy = REMINDER_COPY[locale];
  const of = (kind: TradeEvent["kind"]) => events.filter((event) => event.kind === kind).map((event) => event.trade);
  const join = (trades: StoredTrade[]) => [...new Set(trades.map((trade) => trade.symbol))].join(", ");
  const [due, ended, fresh] = [of("due"), of("ended"), of("new")];
  // Trades due together can only differ in date when one of them is overdue; the earliest is the urgent one.
  const firstSale = due.map((trade) => trade.exitDate).sort()[0];
  return [
    ...(due.length > 0 ? [copy.due(join(due), formatDate(firstSale, locale))] : []),
    ...(ended.length === 1 ? [endedTitle(ended[0], locale)] : ended.length > 1 ? [copy.subjectEnded(ended.length)] : []),
    ...(fresh.length > 0 ? [copy.subjectNew(join(fresh))] : []),
  ].join(". ");
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

function toText(block: Block): string {
  switch (block.type) {
    case "title":
      return `${block.text}\n${"-".repeat(block.text.length)}`;
    case "facts":
      return block.rows.map(({ label, value, note }) => `${label}: ${value}${note ? ` (${note})` : ""}`).join("\n");
    case "link":
      return `${block.text}: ${block.url}`;
    case "links":
      return block.links.map(({ text, url, note }) => `${text}${note ? ` (${note})` : ""}\n${url}`).join("\n\n");
    default:
      return block.text;
  }
}

/* Mail apps ignore most stylesheets, so every style is inline. The colors are the site's light theme. */
const STYLES = {
  title: "margin:28px 0 8px;font-size:20px;line-height:1.3;color:#161a3a",
  subtitle: "margin:20px 0 6px;font-size:16px;line-height:1.3;color:#161a3a",
  text: "margin:0 0 8px",
  muted: "margin:0 0 8px;font-size:14px;color:#565b7e",
  warning: "margin:8px 0;padding:10px 12px;background:#fff3d1;color:#4a3500;border-radius:6px",
};

function toHtml(block: Block): string {
  switch (block.type) {
    case "title":
      return `<h2 style="${STYLES.title}">${escapeHtml(block.text)}</h2>`;
    case "subtitle":
      return `<h3 style="${STYLES.subtitle}">${escapeHtml(block.text)}</h3>`;
    case "facts": {
      const rows = block.rows.map(({ label, value, note }) => {
        const small = note ? `<br><span style="font-size:14px;color:#565b7e">${escapeHtml(note)}</span>` : "";
        const cell = "padding:8px 0;border-top:1px solid #d3d7e6;vertical-align:top;text-align:left";
        return `<tr><th scope="row" style="${cell};padding-right:16px;font-weight:normal;color:#565b7e">${escapeHtml(label)}</th><td style="${cell}"><strong>${escapeHtml(value)}</strong>${small}</td></tr>`;
      });
      return `<table style="width:100%;margin:12px 0;border-collapse:collapse;font-size:16px">${rows.join("")}</table>`;
    }
    case "link":
      return `<p style="margin:28px 0 16px"><a href="${escapeHtml(block.url)}" style="color:#2f3fc4">${escapeHtml(block.text)}</a></p>`;
    case "links": {
      const items = block.links.map(({ text, url, note }) => {
        const small = note ? ` <span style="font-size:14px;color:#565b7e">${escapeHtml(note)}</span>` : "";
        return `<li style="margin:0 0 8px"><a href="${escapeHtml(url)}" style="color:#2f3fc4">${escapeHtml(text)}</a>${small}</li>`;
      });
      return `<ul style="margin:0;padding-left:20px">${items.join("")}</ul>`;
    }
    default:
      return `<p style="${STYLES[block.type]}">${escapeHtml(block.text)}</p>`;
  }
}

/** One email with everything in `events`, which must not be empty. */
export function writeEmail(events: TradeEvent[], news: StockNews, locale: Locale, siteUrl: string | null): Email {
  const subject = writeSubject(events, locale);
  // Two setups can trigger on the same stock; its news is only worth reading once.
  const described = new Set<string>();
  const blocks = events.flatMap((event) => {
    const { symbol } = event.trade;
    const extra = described.has(symbol) ? [] : describeNews(event, news, locale);
    described.add(symbol);
    return [...DESCRIBE[event.kind](event.trade, locale), ...extra];
  });
  if (siteUrl) {
    blocks.push({ type: "link", text: REMINDER_COPY[locale].open, url: `${siteUrl}/#calendar` });
  }
  if (events.some((event) => event.kind !== "new")) {
    blocks.push({ type: "muted", text: UI_COPY[locale].followsRules });
  }
  blocks.push({ type: "muted", text: SWING_COPY[locale].disclaimer });

  return {
    subject,
    text: `${blocks.map(toText).join("\n\n")}\n`,
    html: `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(subject)}</title></head><body style="margin:0;background:#ffffff"><div style="max-width:560px;margin:0 auto;padding:8px 20px 28px;font-family:'Helvetica Neue',Arial,sans-serif;font-size:16px;line-height:1.5;color:#161a3a">${blocks.map(toHtml).join("")}</div></body></html>`,
  };
}
