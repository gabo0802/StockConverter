import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { afterAll, beforeAll, vi } from "vitest";
import { GET as cronRoute } from "@/app/api/cron/paper-trades/route";
import { GET as logRoute } from "@/app/api/paper-trades/route";
import { getSql } from "@/lib/db";
import { runPaperLog } from "@/lib/paper-trades/job";
import { getPaperLog, summarizeSetup } from "@/lib/paper-trades/report";
import type { LoggedTrade, PaperLogResponse } from "@/lib/paper-trades/types";
import { addTradingDays, isTradingDay } from "@/lib/swing/calendar";
import type { PriceCandle } from "@/lib/types";
import { fetchCalls, fetchDailyCandles, fetchOptionExpirations, fetchQuoteSnapshots } from "@/lib/yahoo";

vi.mock("@/lib/yahoo", () => ({
  fetchCalls: vi.fn(),
  fetchDailyCandles: vi.fn(),
  fetchOptionExpirations: vi.fn(),
  fetchQuoteSnapshots: vi.fn(),
}));

const run = promisify(execFile);
const PORT = 5600 + Math.floor(Math.random() * 300);
const DAY_MS = 24 * 60 * 60 * 1000;
const START = "2026-02-02";
const session = (offset: number) => (offset === 0 ? START : addTradingDays(START, offset));
const at = (date: string, utcTime = "22:30") => Date.parse(`${date}T${utcTime}:00Z`);

/** Trading days: about 13 months before the log starts, then 30 after. */
const CALENDAR = Array.from({ length: 460 }, (_, index) =>
  new Date(Date.parse(START) + (index - 400) * DAY_MS).toISOString().slice(0, 10),
).filter(isTradingDay);

type Bar = Partial<Omit<PriceCandle, "time">>;
interface Script {
  gapOn?: number;
  /** Bars by number of sessions after the log's first day. */
  bars?: Record<number, Bar>;
  missing?: number[];
  splitOn?: number;
  failsOn?: number[];
}

/** The gap's plan: buy up to about 109.2, stop about 103.1, target about 115.4. */
const SCRIPTS: Record<string, Script> = {
  AAPL: { gapOn: 0, bars: { 3: { high: 118 } } },
  MSFT: { gapOn: 0, bars: { 2: { low: 101 } } },
  AMZN: { gapOn: 0 },
  NFLX: { gapOn: 0, bars: { 1: { open: 112, high: 113 } } },
  AMD: { gapOn: 0, bars: { 1: { open: 102, low: 101 } } },
  TSLA: { gapOn: -1 },
  META: { gapOn: 5, bars: { 8: { high: 118 } } },
  NVDA: { gapOn: 1, failsOn: [1] },
  GOOGL: { gapOn: 0, missing: [3] },
  WMT: { gapOn: 0, splitOn: 4, bars: { 6: { high: 118 } } },
};
const MISSED_SESSION = 5;

function history(symbol: string, today: string): PriceCandle[] {
  const { gapOn, bars = {}, missing = [], splitOn } = SCRIPTS[symbol] ?? {};
  const scale = splitOn !== undefined && today >= session(splitOn) ? 0.5 : 1;
  const startIndex = CALENDAR.indexOf(START);
  return CALENDAR.flatMap((date, index) => {
    const offset = index - startIndex;
    if (date > today || missing.includes(offset)) {
      return [];
    }
    const isGap = offset === gapOn;
    const price = gapOn !== undefined && offset >= gapOn ? 108 : 100;
    const bar = {
      open: isGap ? 106 : price,
      high: price + (isGap ? 0.5 : 1),
      low: isGap ? 105.5 : price - 1,
      close: price,
      ...bars[offset],
    };
    return [
      {
        time: `${date}T14:30:00.000Z`,
        open: bar.open * scale,
        high: bar.high * scale,
        low: bar.low * scale,
        close: bar.close * scale,
        volume: isGap ? 5000 : 1000,
      },
    ];
  });
}

function setMarket(offset: number) {
  const today = session(offset);
  vi.mocked(fetchDailyCandles).mockImplementation(async (symbol) => {
    if (SCRIPTS[symbol]?.failsOn?.includes(offset)) {
      throw new Error("Yahoo is down");
    }
    return history(symbol, today);
  });
  vi.mocked(fetchOptionExpirations).mockResolvedValue([new Date(at(today, "00:00") + 45 * DAY_MS)]);
  vi.mocked(fetchCalls).mockImplementation(async (symbol) => [
    // The option gains 50 cents a day. Amazon's has no buyers on its last day.
    { strike: 108, bid: symbol === "AMZN" && offset === 10 ? 0 : 5 + offset / 2, ask: 5.2 + offset / 2, openInterest: 900 },
  ]);
}

async function dump() {
  const sql = getSql();
  return JSON.stringify([
    await sql`select * from paper_runs order by session_date`,
    await sql`select * from paper_trades order by id`,
    await sql`select * from paper_option_quotes order by trade_id, session_date`,
  ]);
}

async function readyLog(now: number) {
  const log = await getPaperLog(now);
  if (log.state !== "ready") {
    throw new Error("The log is not ready.");
  }
  return log;
}

describe("paper-trade log", () => {
  let server: PGLiteSocketServer;
  let database: PGlite;
  let log: Extract<PaperLogResponse, { state: "ready" }>;
  const gapTrade = (symbol: string) =>
    log.trades.find((trade) => trade.symbol === symbol && trade.setupId === "big_gap_up") as LoggedTrade;

  beforeAll(async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    database = await PGlite.create();
    server = new PGLiteSocketServer({ db: database, port: PORT, host: "127.0.0.1", maxConnections: 5 });
    await server.start();
    vi.stubEnv("DATABASE_URL", `postgres://postgres:postgres@127.0.0.1:${PORT}/postgres?sslmode=disable`);
    vi.mocked(fetchQuoteSnapshots).mockResolvedValue([
      { symbol: "AAPL", longName: "Apple Inc.", nextEarnings: new Date("2026-02-06T21:00:00Z") },
    ] as Awaited<ReturnType<typeof fetchQuoteSnapshots>>);
  }, 30_000);

  afterAll(async () => {
    await getSql().end();
    await server.stop();
    await database.close();
    vi.unstubAllEnvs();
  });

  it("is not set up before the tables exist, and creates them once", async () => {
    expect(await getPaperLog()).toEqual({ state: "not_set_up" });
    const migrate = async () => (await run("npx", ["tsx", "scripts/migrate.ts"], { env: process.env })).stdout;
    expect(await migrate()).toContain("Applied 001_paper_trades.sql");
    expect(await migrate()).not.toContain("Applied");
    expect(await getPaperLog()).toMatchObject({ state: "ready", startedOn: null, trades: [] });
  }, 30_000);

  it("does nothing on closed days, before the close, or without fresh prices", async () => {
    setMarket(0);
    const skipped = (reason: string) => ({ status: "skipped", reason });
    expect(await runPaperLog(at("2026-02-01"))).toEqual(skipped("market_closed"));
    expect(await runPaperLog(at("2026-02-16"))).toEqual(skipped("market_closed"));
    // 21:30 UTC is 4:30 PM in New York in winter; 22:30 is late enough in winter and summer.
    expect(await runPaperLog(at(START, "21:30"))).toEqual(skipped("too_early"));
    expect(await runPaperLog(at(session(1)))).toEqual(skipped("prices_not_ready"));
    expect((await readyLog(at(START))).startedOn).toBeNull();
  });

  it("records each day once, however often it runs", async () => {
    for (let offset = 0; offset <= 22; offset += 1) {
      if (offset === MISSED_SESSION) {
        continue;
      }
      setMarket(offset);
      const now = at(session(offset));
      const result = await runPaperLog(now);
      expect(result).toMatchObject({ status: "recorded", session: session(offset) });
      if (offset === 0) {
        expect(result).toMatchObject({ recorded: 7, missingSymbols: [] });
      }
      if (offset === 1) {
        expect(result).toMatchObject({ missingSymbols: ["NVDA"] });
      }
      if (offset === MISSED_SESSION + 1) {
        expect(result).toMatchObject({ lateDays: [session(3), session(MISSED_SESSION)] });
      }
      const before = await dump();
      await Promise.all([runPaperLog(now), runPaperLog(now)]);
      expect(await dump()).toBe(before);
    }
    log = await readyLog(at(session(22)));
  }, 60_000);

  it("keeps the card exactly as it was shown", () => {
    expect(gapTrade("AAPL")).toMatchObject({
      displayName: "Apple Inc.",
      rulesVersion: "1",
      signalDate: START,
      exitDate: session(10),
      recordedLate: false,
      nextEarnings: "2026-02-06",
      earningsKnown: true,
      warnings: expect.arrayContaining(["earnings_before_exit"]),
      option: { strike: 108, expiration: "2026-03-19" },
      plan: { signalClose: 108 },
    });
    expect(gapTrade("AAPL").checks.map((check) => check.id)).toEqual(["big_gap", "held_gains", "heavy_volume"]);
  });

  it("follows trades to every kind of ending", () => {
    const { target, stop } = gapTrade("AAPL").plan;
    expect(gapTrade("AAPL")).toMatchObject({
      status: "finished", reason: "target", exitPrice: target, closedOn: session(3), daysHeld: 3, entryDate: session(1),
    });
    expect(gapTrade("MSFT")).toMatchObject({ status: "finished", reason: "stop", exitPrice: stop, closedOn: session(2) });
    expect(gapTrade("AMZN")).toMatchObject({ status: "finished", reason: "time", exitPrice: 108, closedOn: session(10), daysHeld: 10 });
    expect(gapTrade("NFLX")).toMatchObject({ status: "skipped", reason: "above_limit", returnPct: null });
    expect(gapTrade("AMD")).toMatchObject({ status: "skipped", reason: "below_stop", returnPct: null });
    expect(gapTrade("AAPL").returnPct).toBeCloseTo(100 * ((target * 0.9995) / (108 * 1.0005) - 1), 6);
  });

  it("never logs a trade that began before the log", () => {
    expect(gapTrade("TSLA")).toBeUndefined();
    expect(log.trades.every((trade) => trade.signalDate >= START)).toBe(true);
  });

  it("catches up on missed days and failed stocks, and says what was lost", () => {
    for (const [symbol, offset] of [["META", MISSED_SESSION], ["NVDA", 1]] as const) {
      expect(gapTrade(symbol)).toMatchObject({
        signalDate: session(offset), recordedLate: true, earningsKnown: false, option: null, status: "finished", optionReturnPct: null,
      });
    }
    // One price never arrived, so that trade has no made-up ending.
    expect(gapTrade("GOOGL")).toMatchObject({ status: "unresolved", reason: "prices_missing", missingDay: session(3), returnPct: null });
    expect(log.incompleteDays).toEqual([{ date: session(3), symbols: ["GOOGL"], wholeDay: false }]);
    expect(log.behind).toBe(false);
  });

  it("follows a trade through a stock split in signal-day prices", () => {
    const { plan, ...trade } = gapTrade("WMT");
    expect(trade).toMatchObject({ status: "finished", reason: "target", exitPrice: plan.target, entry: 108, priceFactor: 0.5 });
    // The contract was rewritten by the split, so there is no honest closing quote.
    expect(trade.optionReturnPct).toBeNull();
  });

  it("uses only real option quotes and leaves gaps", () => {
    // Bought at the $5.20 ask, sold three days later at the $6.50 bid.
    expect(gapTrade("AAPL").optionQuotes).toMatchObject({ signal: { bid: 5, ask: 5.2 }, exit: { bid: 6.5, ask: 6.7 } });
    expect(gapTrade("AAPL").optionReturnPct).toBeCloseTo(25, 6);
    expect(gapTrade("AMZN").optionQuotes.exit).toBeNull();
    expect(gapTrade("AMZN").optionReturnPct).toBeNull();
  });

  it("compares with holding once the log is old enough, and gives no totals yet", () => {
    // Amazon stayed at 108 the whole time, Apple too apart from one spike.
    expect(gapTrade("AMZN").holdPct).toBeCloseTo(0, 6);
    expect(log.setups.big_gap_up).toMatchObject({ skipped: 2, result: null });
    expect(log.setups.big_gap_up.finished).toBe(6);
  });

  it("notices when the job stops running", async () => {
    expect((await readyLog(at(session(23)))).behind).toBe(false);
    expect((await readyLog(at(session(24)))).behind).toBe(true);
  });

  it("keeps older rules apart after a rule change", async () => {
    const sql = getSql();
    await sql`update paper_runs set rules_version = '0'`;
    await sql`update paper_trades set rules_version = '0'`;
    await sql`update paper_trades set status = 'open', closed_on = null where symbol = 'AMZN' and setup_id = 'big_gap_up'`;
    setMarket(24);
    await runPaperLog(at(session(24)));
    log = await readyLog(at(session(24)));
    expect(log).toMatchObject({ startedOn: session(24), sessions: 1 });
    expect(gapTrade("AMZN")).toMatchObject({ status: "unresolved", reason: "rules_changed" });
    expect(log.setups.big_gap_up.finished).toBe(0);
    expect(log.incompleteDays).toContainEqual(expect.objectContaining({ date: session(23), wholeDay: true }));
  });

  it("only lets Vercel run the job, and publishes the log", async () => {
    const call = (authorization?: string) =>
      cronRoute(new Request("http://localhost/api/cron/paper-trades", { headers: authorization ? { authorization } : {} }));
    expect((await call("Bearer undefined")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect((await call()).status).toBe(401);
    vi.useFakeTimers({ now: at("2026-02-01"), toFake: ["Date"] });
    expect(await (await call("Bearer s3cret")).json()).toEqual({ status: "skipped", reason: "market_closed" });
    vi.useRealTimers();
    const response = await logRoute(new Request("http://localhost/api/paper-trades"));
    expect(await response.json()).toMatchObject({ state: "ready" });
  });
});

describe("paper-trade totals", () => {
  const finished = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      id: index, symbol: "SPY", setupId: "trend_dip", rulesVersion: "1", status: "finished",
      signalDate: addTradingDays(START, 1 + index), returnPct: 3, holdPct: 1, optionReturnPct: null,
    })) as unknown as LoggedTrade[];

  it("needs both enough trades and enough weeks", () => {
    expect(summarizeSetup("trend_dip", finished(29), 60).result).toBeNull();
    expect(summarizeSetup("trend_dip", finished(30), 39).result).toBeNull();
    expect(summarizeSetup("trend_dip", finished(30), 40).result).toMatchObject({ record: { signals: 30, edgePct: 2 }, optionReturnPct: null });
  });
});

it("works without a database", async () => {
  vi.stubEnv("DATABASE_URL", "");
  expect(await getPaperLog()).toEqual({ state: "not_set_up" });
  vi.unstubAllEnvs();
});
