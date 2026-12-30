import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll, beforeAll, beforeEach, vi } from "vitest";
import { GET as cronRoute } from "@/app/api/cron/paper-trades/route";
import { getSql } from "@/lib/db";
import { runPaperLog } from "@/lib/paper-trades/job";
import { insertTrade, saveProgress, type StoredTrade } from "@/lib/paper-trades/store";
import { writeEmail, type StockNews } from "@/lib/reminders/email";
import { findEvents } from "@/lib/reminders/events";
import { sendReminders } from "@/lib/reminders/job";
import { sampleEvents } from "@/lib/reminders/sample";
import { readEmailSettings } from "@/lib/reminders/settings";
import { addTradingDays } from "@/lib/swing/calendar";
import { fetchHeadlines, fetchQuoteSnapshots } from "@/lib/yahoo";

const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock("nodemailer", () => ({ createTransport: () => ({ sendMail, close: vi.fn() }) }));
vi.mock("@/lib/yahoo", () => ({ fetchHeadlines: vi.fn(), fetchQuoteSnapshots: vi.fn() }));
vi.mock("@/lib/paper-trades/job", () => ({ runPaperLog: vi.fn() }));

const TODAY = "2026-12-28";
const TOMORROW = addTradingDays(TODAY, 1);
const NOW = Date.parse(`${TODAY}T22:30:00Z`);
const NO_NEWS: StockNews = { headlines: new Map(), nextEarnings: new Map() };
const [due, ended, fresh] = sampleEvents(TODAY).map((event) => event.trade);
const kinds = (trades: StoredTrade[], today = TODAY) => findEvents(trades, today).map(({ kind, trade }) => `${kind} ${trade.symbol}`);

describe("which trades are worth an email", () => {
  it("lists sales first, then endings, then new setups", () => {
    expect(kinds([fresh, ended, due])).toEqual(["due MSFT", "ended AMD", "new AAPL"]);
  });

  it("stays quiet when there is nothing to act on", () => {
    expect(kinds([{ ...due, exitDate: addTradingDays(TODAY, 2) }])).toEqual([]);
    expect(kinds([{ ...fresh, status: "skipped", reason: "above_limit", closedOn: TODAY }])).toEqual([]);
    // Found a day late: its open has passed.
    expect(kinds([{ ...fresh, recordedLate: true }], TOMORROW)).toEqual([]);
  });

  it("keeps an ending for a week in case an evening fails, then drops it", () => {
    expect(kinds([ended], addTradingDays(TODAY, 5))).toEqual(["ended AMD"]);
    expect(kinds([ended], addTradingDays(TODAY, 6))).toEqual([]);
  });

  it("speaks up when a trade can no longer be followed", () => {
    const lost: StoredTrade = { ...due, status: "unresolved", reason: "rules_changed", closedOn: TODAY, returnPct: null };
    expect(kinds([lost])).toEqual(["ended MSFT"]);
    const { subject, text } = writeEmail(findEvents([lost], TODAY), NO_NEWS, "en", null);
    expect(subject).toBe("MSFT is no longer being followed");
    expect(text).toContain("the plan still stands: stop $384.00, target $424.00");
  });
});

describe("the email", () => {
  it("has the plan and an honest record for a new setup", () => {
    const { subject, text } = writeEmail(findEvents([fresh], TODAY), NO_NEWS, "en", null);
    expect(subject).toBe("New setup: AAPL");
    expect(text).toContain("No proven edge.");
    expect(text).toContain("Buy at the open on Tue, Dec 29: up to $252.40 (skip it if it opens higher)");
    expect(text).toContain("Stop: $240.40");
    expect(text).toContain("$910 per contract");
    expect(text).toContain("not financial advice");
    expect(text).not.toContain("undefined");
  });

  it("says when the earnings date is unknown", () => {
    const { text } = writeEmail(findEvents([{ ...fresh, earningsKnown: false }], TODAY), NO_NEWS, "en", null);
    expect(text).toContain("The earnings date was not available");
  });

  it("is written in Spanish for Spanish readers", () => {
    const { subject, text, html } = writeEmail(findEvents([due, ended, fresh], TODAY), NO_NEWS, "es", "https://example.com");
    expect(subject).toBe("Vender MSFT a más tardar el mar, 29 dic. AMD tocó su objetivo. Nueva oportunidad: AAPL");
    expect(text).toContain("Sin ventaja comprobada.");
    expect(html).toContain('<html lang="es">');
    expect(html).toContain('href="https://example.com/#calendar"');
  });

  it("shows prices as they are after a split", () => {
    const { text } = writeEmail(findEvents([{ ...due, priceFactor: 0.5 }], TODAY), NO_NEWS, "en", null);
    expect(text).toContain("$192.00 (stop) or $212.00 (target)");
  });

  it("escapes headlines", () => {
    const headlines = new Map([["AAPL", [{ title: '<img src=x> "A&B"', url: "https://example.com/?a=1&b=2", publisher: "P", publishedAt: new Date(NOW) }]]]);
    const { html } = writeEmail(findEvents([fresh], TODAY), { ...NO_NEWS, headlines }, "en", null);
    expect(html).not.toContain("<img");
    expect(html).toContain("https://example.com/?a=1&#38;b=2");
  });
});

describe("email settings", () => {
  const SMTP_URL = "smtps://me%40example.com:pass@smtp.example.com";

  it("is off without settings, and reads a list of people with their language", () => {
    expect(readEmailSettings({})).toBeNull();
    expect(readEmailSettings({ SMTP_URL, EMAIL_TO: "Me@example.com, dad@example.com:es, me@example.com" })).toEqual({
      smtpUrl: SMTP_URL,
      from: "me@example.com",
      recipients: [{ address: "me@example.com", locale: "en" }, { address: "dad@example.com", locale: "es" }],
    });
  });

  it("refuses mistakes without repeating them in the logs", () => {
    expect(() => readEmailSettings({ SMTP_URL })).toThrow("both");
    for (const url of ["smtp.example.com", "smtp://me%40example.com:pass@smtp.example.com"]) {
      expect(() => readEmailSettings({ SMTP_URL: url, EMAIL_TO: "me@example.com" })).toThrow("SMTP_URL must look like");
    }
    expect(() => readEmailSettings({ SMTP_URL: "smtps://resend:key@smtp.example.com", EMAIL_TO: "me@example.com" })).toThrow("EMAIL_FROM");
    for (const EMAIL_TO of ["me@example.com:fr", "secret-typo", "me@example.com:en:es"]) {
      expect(() => readEmailSettings({ SMTP_URL, EMAIL_TO })).toThrow(/^EMAIL_TO must look like: me@example.com:en, dad@example.com:es$/);
    }
  });
});

describe("sending reminders", () => {
  let server: PGLiteSocketServer;
  let database: PGlite;
  const sentTo = () => sendMail.mock.calls.map(([message]) => `${message.to}: ${message.subject}`);

  beforeAll(async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const port = 5950 + Math.floor(Math.random() * 40);
    database = await PGlite.create();
    server = new PGLiteSocketServer({ db: database, port, host: "127.0.0.1", maxConnections: 5 });
    await server.start();
    vi.stubEnv("DATABASE_URL", `postgres://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`);
    vi.stubEnv("SMTP_URL", "smtps://me%40example.com:pass@smtp.example.com");
    vi.stubEnv("EMAIL_TO", "me@example.com, dad@example.com:es");
    vi.stubEnv("CRON_SECRET", "s3cret");
    await promisify(execFile)("npx", ["tsx", "scripts/migrate.ts"], { env: process.env });
    const sql = getSql();
    for (const trade of [due, ended, fresh]) {
      const id = await insertTrade(sql, trade);
      await saveProgress(sql, id as number, trade);
    }
  }, 30_000);

  afterAll(async () => {
    await getSql().end();
    await server.stop();
    await database.close();
    vi.unstubAllEnvs();
  });

  beforeEach(async () => {
    await getSql()`delete from trade_emails`;
    sendMail.mockReset().mockResolvedValue({});
    vi.mocked(fetchHeadlines).mockReset().mockResolvedValue([]);
    vi.mocked(fetchQuoteSnapshots).mockReset().mockResolvedValue([]);
  });

  it("sends each person one email in their language, however often it runs", async () => {
    const results = await Promise.all([sendReminders(NOW), sendReminders(NOW)]);
    expect(results.map((result) => result.status === "done" && result.sent).sort()).toEqual([0, 2]);
    expect(sentTo()).toEqual([
      "me@example.com: Sell MSFT by Tue, Dec 29. AMD hit its target. New setup: AAPL",
      "dad@example.com: Vender MSFT a más tardar el mar, 29 dic. AMD tocó su objetivo. Nueva oportunidad: AAPL",
    ]);
    expect(await sendReminders(NOW)).toEqual({ status: "done", sent: 0, failed: 0 });
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it("tries again only for the person whose email failed", async () => {
    sendMail.mockRejectedValueOnce(new Error("Mailbox unavailable"));
    expect(await sendReminders(NOW)).toEqual({ status: "done", sent: 1, failed: 1 });
    sendMail.mockClear();
    expect(await sendReminders(NOW)).toEqual({ status: "done", sent: 1, failed: 0 });
    expect(sentTo()).toEqual([expect.stringContaining("me@example.com")]);
  });

  it("brings an unsent ending along the next evening, without the setup that has passed", async () => {
    await sendReminders(Date.parse(`${TOMORROW}T22:30:00Z`));
    expect(sentTo()[0]).toBe("me@example.com: Sell MSFT by Tue, Dec 29. AMD hit its target");
  });

  it("adds recent headlines and upcoming earnings, and copes without them", async () => {
    const story = (title: string, date: string) => ({ title, url: "https://example.com", publisher: "P", publishedAt: new Date(date) });
    vi.mocked(fetchHeadlines).mockResolvedValue([story("Fresh story", `${TODAY}T15:00:00Z`), story("Old story", "2026-12-01T15:00:00Z")]);
    vi.mocked(fetchQuoteSnapshots).mockResolvedValue([
      { symbol: "AAPL", nextEarnings: new Date("2027-01-28T21:30:00Z") },
      { symbol: "MSFT", nextEarnings: new Date("2026-10-28T21:30:00Z") },
    ] as Awaited<ReturnType<typeof fetchQuoteSnapshots>>);
    await sendReminders(NOW);
    const { text } = sendMail.mock.calls[0][0];
    expect(text).toContain("Fresh story");
    expect(text).not.toContain("Old story");
    expect(text.match(/Next earnings/g)).toHaveLength(1);
    expect(text).toContain("Next earnings: Thu, Jan 28.");

    await getSql()`delete from trade_emails`;
    vi.mocked(fetchHeadlines).mockRejectedValue(new Error("Yahoo is down"));
    vi.mocked(fetchQuoteSnapshots).mockRejectedValue(new Error("Yahoo is down"));
    expect(await sendReminders(NOW)).toMatchObject({ sent: 2, failed: 0 });
  });

  describe("from the daily job", () => {
    const call = () => cronRoute(new Request("http://localhost/api/cron/paper-trades", { headers: { authorization: "Bearer s3cret" } }));
    const recorded = { status: "recorded" as const, session: TODAY, recorded: 1, ended: 1, lateDays: [], missingSymbols: [] };

    beforeEach(() => {
      vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
      vi.mocked(runPaperLog).mockResolvedValue(recorded);
    });
    afterEach(() => vi.useRealTimers());

    it("sends after the log is saved, and not when the log was skipped", async () => {
      vi.mocked(runPaperLog).mockResolvedValueOnce({ status: "skipped", reason: "prices_not_ready" });
      expect((await call()).status).toBe(503);
      expect(sendMail).not.toHaveBeenCalled();
      const response = await call();
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ...recorded, emails: { status: "done", sent: 2, failed: 0 } });
    });

    it("shows a failed run when an email fails or the settings are wrong", async () => {
      sendMail.mockRejectedValue(new Error("Login refused"));
      const response = await call();
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ ...recorded, emails: { status: "done", sent: 0, failed: 2 } });
      vi.stubEnv("EMAIL_TO", "oops");
      expect((await call()).status).toBe(500);
      vi.stubEnv("EMAIL_TO", "me@example.com, dad@example.com:es");
    });

    it("carries on as before when emails are not set up", async () => {
      vi.stubEnv("SMTP_URL", "");
      vi.stubEnv("EMAIL_TO", "");
      const response = await call();
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ emails: { status: "not_set_up" } });
    });
  });
});
