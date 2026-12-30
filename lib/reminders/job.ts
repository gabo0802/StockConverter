import { createTransport } from "nodemailer";
import { getSql } from "@/lib/db";
import { getNewYorkDateKey } from "@/lib/indicators";
import { readTrades } from "@/lib/paper-trades/store";
import { writeEmail, type StockNews } from "@/lib/reminders/email";
import { findEvents, type TradeEvent } from "@/lib/reminders/events";
import { readEmailSettings, type EmailSettings, type Recipient } from "@/lib/reminders/settings";
import { mapLimited } from "@/lib/swing/service";
import { fetchHeadlines, fetchQuoteSnapshots, type Headline } from "@/lib/yahoo";

const HEADLINES_PER_STOCK = 2;
const HEADLINE_MAX_AGE_DAYS = 3;
/** The whole job has 60 seconds, so a mail server that hangs has to be dropped. */
const MAIL_TIMEOUT_MS = 10_000;

export type RemindersResult = { status: "not_set_up" } | { status: "done"; sent: number; failed: number };

/** Headlines and earnings dates. The email is still useful without them, so failures only leave gaps. */
export async function loadNews(symbols: string[], now: number): Promise<StockNews> {
  const today = getNewYorkDateKey(new Date(now).toISOString());
  const [headlines, quotes] = await Promise.all([
    mapLimited(symbols, async (symbol) => {
      try {
        const since = now - HEADLINE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
        const recent = (await fetchHeadlines(symbol)).filter(({ publishedAt }) => publishedAt.getTime() >= since);
        return [symbol, recent.slice(0, HEADLINES_PER_STOCK)] as const;
      } catch (error) {
        console.error(`Headlines failed for ${symbol}`, error);
        return [symbol, [] as Headline[]] as const;
      }
    }),
    fetchQuoteSnapshots(symbols).catch((error) => {
      console.error("Earnings dates failed for the reminder email", error);
      return [];
    }),
  ]);
  const nextEarnings = quotes.flatMap(({ symbol, nextEarnings: date }) => {
    const dateKey = date && getNewYorkDateKey(date.toISOString());
    return symbol && dateKey && dateKey > today ? [[symbol, dateKey] as const] : [];
  });
  return { headlines: new Map(headlines), nextEarnings: new Map(nextEarnings) };
}

export function siteUrl(): string | null {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : null;
}

export function openMailer({ smtpUrl }: EmailSettings) {
  const url = new URL(smtpUrl);
  return createTransport({
    host: url.hostname,
    port: url.port ? Number(url.port) : undefined,
    secure: true,
    auth: url.username ? { user: decodeURIComponent(url.username), pass: decodeURIComponent(url.password) } : undefined,
    connectionTimeout: MAIL_TIMEOUT_MS,
    greetingTimeout: MAIL_TIMEOUT_MS,
    socketTimeout: MAIL_TIMEOUT_MS,
  });
}

const eventKey = (tradeId: number, kind: string, recipient: string) => `${tradeId}/${kind}/${recipient}`;

/**
 * Emails each person what is new since their last email, or nothing. Runs after the paper-trade
 * log is saved and reads from it, so it can be repeated safely.
 */
export async function sendReminders(now: number = Date.now()): Promise<RemindersResult> {
  const settings = readEmailSettings();
  if (!settings) {
    return { status: "not_set_up" };
  }
  const sql = getSql();
  const events = findEvents(await readTrades(sql), getNewYorkDateKey(new Date(now).toISOString()));
  if (events.length === 0) {
    return { status: "done", sent: 0, failed: 0 };
  }
  const already = await sql<Array<{ tradeId: number; kind: string; recipient: string }>>`
    select trade_id as "tradeId", kind, recipient from trade_emails
    where trade_id in ${sql(events.map((event) => event.trade.id))}`;
  const sentKeys = new Set(already.map((row) => eventKey(row.tradeId, row.kind, row.recipient)));
  const isUnsent = ({ trade, kind }: TradeEvent, { address }: Recipient) => !sentKeys.has(eventKey(trade.id, kind, address));
  const waiting = settings.recipients.filter((person) => events.some((event) => isUnsent(event, person)));
  if (waiting.length === 0) {
    return { status: "done", sent: 0, failed: 0 };
  }

  const unsent = events.filter((event) => waiting.some((person) => isUnsent(event, person)));
  const news = await loadNews([...new Set(unsent.map((event) => event.trade.symbol))], now);
  const mailer = openMailer(settings);
  let sent = 0;
  let failed = 0;
  for (const person of waiting) {
    try {
      // The rows and the email stand or fall together. A second run waits here, then finds nothing left to send.
      await sql.begin(async (transaction) => {
        const claimed: TradeEvent[] = [];
        for (const event of unsent) {
          const rows = await transaction`
            insert into trade_emails (trade_id, kind, recipient) values (${event.trade.id}, ${event.kind}, ${person.address})
            on conflict do nothing returning trade_id`;
          if (rows.length > 0) {
            claimed.push(event);
          }
        }
        if (claimed.length > 0) {
          await mailer.sendMail({ from: settings.from, to: person.address, ...writeEmail(claimed, news, person.locale, siteUrl()) });
          sent += 1;
        }
      });
    } catch (error) {
      failed += 1;
      console.error("A reminder email failed", error);
    }
  }
  mailer.close();
  return { status: "done", sent, failed };
}
