import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { vi } from "vitest";
import { GET } from "@/app/api/cron/option-snapshots/route";
import { getSql } from "@/lib/db";
import { recordOptionSnapshots } from "@/lib/option-study/recorder";
import { getOptionStudyStatus } from "@/lib/option-study/status";
import { fetchDailyCandles, fetchOptionChain } from "@/lib/yahoo";

vi.mock("@/lib/yahoo", () => ({ fetchDailyCandles: vi.fn(), fetchOptionChain: vi.fn() }));
vi.mock("@/lib/watchlist", () => ({ WATCHLIST_SYMBOLS: ["AAPL", "BAC"] }));

const DAY_MS = 24 * 60 * 60 * 1000;
const MONDAY = Date.parse("2027-01-04T16:20:00Z");
const EXPIRATION = new Date("2027-02-19T00:00:00Z");

let market: { price: number; state: string; failing: string[]; strikes: number[] };

function chain(symbol: string, now: number, expiration?: Date) {
  if (market.failing.includes(symbol) || (expiration && market.failing.includes(`${symbol} calls`))) {
    throw new Error("Yahoo is down");
  }
  return {
    price: market.price,
    quotedAt: new Date(now),
    marketState: market.state,
    nextEarnings: undefined,
    expirations: [new Date("2027-01-15T00:00:00Z"), EXPIRATION, new Date("2027-06-18T00:00:00Z")],
    calls: market.strikes.map((strike) => ({
      contractSymbol: `${symbol}270219C${String(strike * 1000).padStart(8, "0")}`,
      strike,
      expiration: EXPIRATION,
      bid: strike === 100 ? 0 : 4,
      ask: 4.2,
      openInterest: 10,
      volume: undefined,
    })),
  } as unknown as Awaited<ReturnType<typeof fetchOptionChain>>;
}

async function record(now: number) {
  vi.mocked(fetchOptionChain).mockImplementation(async (symbol, expiration) => chain(symbol, now, expiration));
  return recordOptionSnapshots(now);
}

describe("option recorder", () => {
  const database = new PGlite();
  const server = new PGLiteSocketServer({ db: database, port: 0 });

  beforeAll(async () => {
    await database.exec(readFileSync("db/migrations/002_option_snapshots.sql", "utf8"));
    await server.start();
    vi.stubEnv("DATABASE_URL", `postgres://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`);
  });

  afterAll(async () => {
    await getSql().end();
    await server.stop();
    vi.unstubAllEnvs();
  });

  beforeEach(async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await database.exec("truncate option_days, option_contracts, option_quotes");
    market = { price: 100, state: "REGULAR", failing: [], strikes: [80, 90, 95, 98, 100, 102, 105, 110, 120] };
    vi.mocked(fetchDailyCandles).mockResolvedValue(
      Array.from({ length: 260 }, (_, index) => {
        const close = index % 2 ? 101 : 100;
        return { time: new Date(MONDAY - (260 - index) * DAY_MS).toISOString(), open: close, high: close, low: close, close, volume: 1 };
      }),
    );
  });

  const rows = async <T>(query: string) => (await database.query<T>(query)).rows;

  it("saves quotes near the money, keeps gaps as gaps, and adds nothing on a second run", async () => {
    const first = await record(MONDAY);
    expect(first).toMatchObject({ day: "2027-01-04", marketOpen: true, failures: [] });
    expect(first.saved.sort()).toEqual(["AAPL", "BAC"]);

    const quotes = await rows<{ strike: number; bid: number; volume: null; implied_volatility: number }>(
      "select strike, bid, volume, implied_volatility from option_quotes join option_contracts on id = contract_id where symbol = 'AAPL' order by strike",
    );
    expect(quotes.map((quote) => quote.strike)).toEqual([90, 95, 98, 102, 105, 110]);
    expect(quotes[3]).toMatchObject({ bid: 4, volume: null });
    expect(quotes[3].implied_volatility).toBeGreaterThan(0.2);

    const second = await record(MONDAY + 3 * 60 * 60 * 1000);
    expect(second).toMatchObject({ saved: [], failures: [], quotes: 0 });
    expect(await rows("select 1 from option_quotes")).toHaveLength(12);
  });

  it("stores a missing bid as missing", async () => {
    market.strikes = [100];
    await record(MONDAY);
    expect(await rows("select bid, implied_volatility from option_quotes")).toEqual([
      { bid: null, implied_volatility: null },
      { bid: null, implied_volatility: null },
    ]);
  });

  it("follows a contract for 12 trading days after the price moves away, even once it is unlisted", async () => {
    await record(MONDAY);
    market.price = 130;
    market.strikes = [90, 95, 98, 102, 105, 130];
    const days = ["05", "06", "07", "08", "11", "12", "13", "14", "15", "19", "20", "21", "22"];
    for (const day of days) {
      await record(Date.parse(`2027-01-${day}T16:20:00Z`));
    }
    const history = (strike: number) =>
      rows<{ day: string; bid: number | null }>(
        `select q.day::text, bid from option_quotes q join option_contracts on id = contract_id where symbol = 'AAPL' and strike = ${strike} order by q.day`,
      );
    const followed = await history(98);
    expect(followed).toHaveLength(13);
    expect(followed.at(-1)).toEqual({ day: "2027-01-21", bid: 4 });
    expect((await history(110))[1]).toEqual({ day: "2027-01-05", bid: null });
  });

  it("keeps the other stocks when one fails, shows the failure, and fills it in on the next run", async () => {
    market.failing = ["BAC"];
    expect(await record(MONDAY)).toMatchObject({ saved: ["AAPL"], failures: [{ symbol: "BAC", error: "Yahoo is down" }] });
    expect(await getOptionStudyStatus(MONDAY)).toMatchObject({ daysRecorded: 1, incompleteSymbols: ["BAC"] });

    market.failing = ["BAC calls"];
    expect((await record(MONDAY)).failures[0].error).toContain("2027-02-19 calls: Yahoo is down");

    market.failing = [];
    expect(await record(MONDAY)).toMatchObject({ saved: ["BAC"], alreadySaved: ["AAPL"], failures: [] });
    expect(await getOptionStudyStatus(MONDAY)).toMatchObject({ daysRecorded: 1, incompleteSymbols: [] });
  });

  it("saves nothing on holidays, weekends or after an early close", async () => {
    expect((await record(Date.parse("2027-01-01T16:20:00Z"))).marketOpen).toBe(false);
    expect((await record(Date.parse("2027-01-02T16:20:00Z"))).marketOpen).toBe(false);
    market.state = "POST";
    expect((await record(Date.parse("2027-11-26T19:20:00Z"))).marketOpen).toBe(false);
    expect(await rows("select 1 from option_days")).toHaveLength(0);
    expect(await getOptionStudyStatus(MONDAY)).toEqual({ state: "waiting" });
  });

  it("only runs for Vercel's scheduler", async () => {
    const call = (headers?: HeadersInit) => GET(new Request("http://localhost/api/cron/option-snapshots", { headers }));
    expect((await call({ authorization: "Bearer undefined" })).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "secret-for-tests");
    expect((await call()).status).toBe(401);
    market.failing = ["BAC"];
    await record(MONDAY);
    vi.setSystemTime(MONDAY);
    expect((await call({ authorization: "Bearer secret-for-tests" })).status).toBe(500);
    market.failing = [];
    expect((await call({ authorization: "Bearer secret-for-tests" })).status).toBe(200);
    vi.useRealTimers();
  });

  it("treats a database without tables as not set up", async () => {
    await database.exec("alter table option_days rename to hidden");
    expect(await getOptionStudyStatus(MONDAY)).toEqual({ state: "not_set_up" });
    await database.exec("alter table hidden rename to option_days");
  });
});
