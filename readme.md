# Strategy Signal Board

Swing-trade setups with a full plan for each trade, plus an hourly board based on the Cardona guide. This app was vibecoded for my dad lol.

- **Swing setups** (daily candles): buy limit, stop, target, sell-by date and a suggested call with delta, theta and whether it looks cheap or expensive
- **Hourly board**: seven Cardona-inspired setups with a rule-by-rule breakdown and chart overlays
- **Track record** next to every setup: how it did on past prices, compared with just holding the same stock
- **Paper-trade log**: every new swing setup saved after the close and followed to its end, to test the rules on days nobody has seen yet
- **Option price recorder**: saves real option quotes each market day, to test whether "cheap" options are actually better
- **Email reminders**: one email after the close, only when there is something to do
- English and Spanish, light and dark

## Disclaimer

This app is for educational use only. It does not place trades and does not provide financial advice.

## Swing Setups

Checked once per day after the close. Trades last 10 trading days at most.

| Setup | Triggers when |
|---|---|
| Dip in an uptrend | Price above its 200-day average, 50-day above 200-day, two-day RSI below 10 |
| Big gap up | Opens at least 1.5 ATR above the last close, closes above its open, on twice the usual volume |

ATR is the stock's average daily range over 14 days. Every plan uses the same levels: buy the next open unless it is more than 0.5 ATR above the signal close, stop 2 ATR below, target 3 ATR above.

The suggested option is the at-the-money call closest to 45 days out. Implied volatility, delta and theta are calculated from the live bid and ask.

## Track Records

```bash
npm run backtest
```

This replays every setup and rewrites `lib/swing/records.json`, which the site displays. **Run it after changing any rule.** The live cards and the backtest use the same code in `lib/swing/setups.ts`, so the record always describes the rule that triggered.

- Swing setups: 63 stocks, about 11 years of daily candles
- Hourly setups: the watchlist, about 21 months of hourly candles (Yahoo's limit)
- "Promising" clears the usual 95% bar. "Strong evidence" needs about 99.7%, because after trying many rules one of them passes 95% by luck

Known limits: the stock list is today's large companies, which flatters past returns, and option results are modelled because past option prices are not free.

## Paper-Trade Log

The backtest found no proven edge, so the real test is what the live rules do from now on. `/api/cron/paper-trades` runs once after each market close (5 to 7 PM New York time, depending on the season) and:

1. saves every new card with its plan, checks, warnings, option idea and the real bid and ask
2. moves every logged trade forward with the same code as the card and the backtest
3. compares finished trades with just holding the same stock

How it stays honest:

- **No backfilling.** Nothing from before the first run is ever added.
- **Rule changes start a new test.** `RULES_VERSION` in `lib/swing/setups.ts` is saved with each trade, and a test fails if the rules change without raising it. Trades still open under the old rules end with no result.
- **Missed days are caught up** from daily prices and marked as recorded late. Option quotes from a missed evening are lost and stay blank.
- **Options use real quotes only**: the ask on the evening a setup appears and the bid on the evening it ends. There is no estimate when one is missing.
- **No totals until a setup has 30 finished trades and the log has 40 market days.**

"Just holding" is the stock's average daily gain since the log started, over the same number of days. The backtest measures it the same way over its own period.

### Setting it up

The paper-trade log and the option price recorder share this setup. The site works without it; both just say they have not started. Everything here is free.

1. Create a free Postgres database, for example at `https://neon.com`, and copy its pooled connection string.
2. In Vercel, open the project's Settings, then Environment Variables, and add for Production:
   - `DATABASE_URL`: the connection string
   - `CRON_SECRET`: a long random password, for example from `openssl rand -hex 32`
3. Create the tables from this folder: `DATABASE_URL="<connection string>" npm run migrate`
4. Redeploy so the site picks up the variables.

Never commit either value: this repository is public. To check the job, open Settings, then Cron Jobs in Vercel and press Run. On a closed day or before 5 PM New York time it correctly answers `skipped`.

## Email Reminders

The paper-trade job sends one email after it saves the log, and nothing on days without news. An email covers:

- **a new setup**, with its plan, option idea, warnings and track record
- **a trade to sell by the next market day**, sent the evening before so there is time to act
- **a trade that ended**: it hit its stop or target, reached its sell-by date, or can no longer be followed

Each stock comes with its next earnings date and up to two headlines from the last three days. Trades follow the rules, not your own account.

Nobody gets the same news twice, even if the job runs again. If an email fails, the job shows as failed in Vercel. Press Run to try again the same evening. Later runs still report endings for a week, but not setups whose open has passed.

### Setting it up

It needs the [paper-trade log](#setting-it-up) running first. Any mail account that allows SMTP works, and Gmail is free:

1. Use a separate Gmail account for sending if you can, because its app password can open the whole mailbox. Turn on 2-Step Verification, then create an app password at `https://myaccount.google.com/apppasswords`.
2. Run `npm run migrate` again, as in the log's setup, to add the table that remembers what was sent.
3. Check the settings by sending a sample with made-up trades. In the address, write `%40` instead of `@` and leave the spaces out of the app password:

   ```bash
   SMTP_URL="smtps://you%40gmail.com:apppassword@smtp.gmail.com" EMAIL_TO="you@example.com:en, dad@example.com:es" npm run test-email
   ```

4. Add both values to Vercel's Environment Variables for Production and redeploy.

`EMAIL_TO` takes any number of people, each with `en` or `es` (English if left out). Set `EMAIL_FROM` too if the SMTP user is not an email address, as with Resend.

## Option Price Recorder

The Cheap / Normal / Expensive label on each card has never been tested, because past option prices are not free. The site can save real quotes every market day and answer the question later. The test was written down before any data existed: [docs/option-study.md](docs/option-study.md).

```bash
DATABASE_URL="postgres://..." npm run option-study
```

This runs the test on the saved quotes. It answers "too early" for about the first six months.

It uses the same database and `CRON_SECRET` as the [paper-trade log](#setting-it-up). Run `npm run migrate` again to add its tables.

`vercel.json` schedules `/api/cron/option-snapshots` twice each weekday. The 16:00 UTC run is 11 AM or noon in New York, which is inside market hours all year, even on days that close at 1 PM. The 19:00 UTC run only fills in what the first one missed. Failures show up in Vercel's logs and on the site.

## Hourly Strategies

Calls: `PM 40 en Hora`, `Canal Bajista`, `Caida Regular/Fuerte`, `Piso Fuerte`, `Primer Gap al Alza`. Puts: `Primera Vela Roja 10am`, `PUT Canal Bajista`.

These are fixed rules based on the source guide. Drop sizes are measured against each stock's own daily range, and volume against the same hour on earlier days. Stocks are ordered by the share of the setup's own rules that pass; time-of-day rules are required for a match but do not add to that score. The page shows the plain count, such as `4 of 5 rules`, because a percentage reads like a chance of winning.

## Tech Stack

- `Next.js 16`
- `React 19`
- `TypeScript`
- `yahoo-finance2`
- `lightweight-charts`
- `Vitest`
- `Testing Library`

## Getting Started

### Requirements

- `Node.js` 22+
- `npm`

### Install

```bash
npm install
```

### Run in Development

```bash
npm run dev
```

Then open `http://localhost:3000`.

### Production Build

```bash
npm run build
npm start
```

## Deploying to Vercel

This project is designed to deploy on `Vercel`.

### Why Vercel

The app uses a server route at `app/api/analyze/route.ts` to fetch Yahoo Finance data and run the strategy engine. That means it needs a platform that can run Next.js server functionality, not just static files.

### One-Time Setup

1. Push this repository to GitHub.
2. Go to `https://vercel.com`.
3. Import `gabo0802/StockConverter`.
4. Keep the detected framework as `Next.js`.
5. Deploy.

### Build Settings

For this repo, the default Vercel settings should work:

- Framework Preset: `Next.js`
- Build Command: `npm run build`
- Install Command: `npm install`
- Output: managed automatically by Vercel

The repo includes a minimal `vercel.json` so Vercel treats the project explicitly as a Next.js app.

### After Deploy

Vercel will give you a live URL such as:

```text
https://stock-converter-your-project.vercel.app
```

Each push to your main branch can automatically trigger a fresh deployment.

## Scripts

- `npm run dev` starts the Next.js dev server
- `npm run build` creates the production build
- `npm start` runs the production server
- `npm run lint` runs ESLint
- `npm test` runs the Vitest suite
- `npm run backtest` re-measures every setup
- `npm run migrate` creates or updates the database tables
- `npm run test-email` sends a sample reminder to check the mail settings
- `npm run option-study` tests the cheap / expensive label on saved quotes

## Project Structure

```text
app/
  api/analyze/route.ts     Hourly analysis for one ticker
  api/cron/paper-trades/   Daily job that updates the paper-trade log and sends reminders
  api/paper-trades/        The paper-trade log
  api/cron/option-snapshots/route.ts  Daily option quote recorder
  api/option-study/route.ts  Recorder progress
  api/swing/route.ts       Swing setups across the watchlist
  api/watchlist/route.ts   Hourly board across the watchlist
  globals.css              Global styling
  layout.tsx               Root layout
  page.tsx                 App entry page

components/
  analyzer-client.tsx      Page shell: tabs, language, theme
  swing-board.tsx          Calendar page: today's answer, calendar and plan
  trade-calendar.tsx       Trades by day (a grid on wide screens, a list on narrow ones)
  trade-plan.tsx           One trade's record, levels, option and warnings
  plan-chart.tsx           Daily candles with the plan drawn on them
  hourly-view.tsx          Hourly page: watchlist, ticker search, rule checklist
  strategy-chart.tsx       Hourly chart
  paper-trades.tsx         Paper-trade log and its totals
  option-study.tsx         Option recorder progress, on the track record page
  track-record.tsx         Verdicts and past results
  use-preference.ts        Remembered language and theme
  use-request.ts           Loading, errors and retries for our own API

db/migrations/             Database tables

lib/
  constants.ts             Strategy labels and defaults
  db.ts                    Database connection
  hourly-text.ts           Spanish for the hourly rules
  indicators.ts            Indicator and candle helpers
  market-clock.ts          Market hours and the close to expect
  paper-trades/            Recording, following and reporting logged trades
  reminders/               Which trades to email about, the email and sending it
  option-study/            Option quote recorder and the cheap / expensive test
  strategy-engine.ts       Hourly strategy evaluation
  swing/                   Daily setups, options maths, calendar, backtest
  types.ts                 Shared types
  ui-copy.ts               English and Spanish page text
  yahoo.ts                 Yahoo Finance integration

tests/
  analyzer-client.test.tsx UI tests
  api-route.test.ts        API tests
  indicators.test.ts       Helper tests
  strategy-engine.test.ts  Strategy engine tests
```

## How It Works

### 1. Data Fetching

The app fetches:

- quote metadata
- recent hourly candles
- recent daily candles

All data is fetched on the server through `yahoo-finance2`.

### 2. Pages

One page with four tabs, kept in the address so they can be bookmarked: `#calendar`, `#hourly` (or `#hourly/SPY` for one stock), `#paper` and `#records`. The language follows the browser until you pick one.

### 3. Charting

The Hourly page shows recent hourly candles plus annotations from the selected strategy. The Calendar page shows daily candles with the plan's buy limit, stop, target and sell-by date.

## API

### `GET /api/analyze?ticker=SPY`

Returns normalized analysis data for the requested ticker.

Example:

```json
{
  "symbol": "SPY",
  "asOf": "2026-05-09T16:00:00.000Z",
  "matchedStrategy": null,
  "summary": "No strategy is fully confirmed right now. Closest setup: PM 40 en Hora.",
  "indicators": {
    "currentPrice": 501,
    "latestClose": 500,
    "latestVolume": 100,
    "averageHourlyVolume": 90,
    "ma20": 499,
    "ma40": 498,
    "ma100": 495,
    "ma200": 490,
    "dailyMa100": 495,
    "dailyMa200": 490,
    "dailySupport": 495,
    "sessionFirstCandleLow": 497
  },
  "signals": [],
  "warnings": [],
  "annotations": [],
  "candles": {
    "hourly": [],
    "daily": []
  },
  "strategies": [],
  "disclaimer": "Educational use only. This app summarizes a rule-based interpretation of the Cardona guide and is not financial advice."
}
```

### Error Cases

- `400` when `ticker` is missing or invalid
- `404` when Yahoo does not know the ticker
- `502` when Yahoo/upstream analysis fails

### `GET /api/swing`

Returns new setups, running trades and the date of the last completed daily candle. Cached for 10 minutes.

### `GET /api/paper-trades`

Returns the paper-trade log, or `{ "state": "not_set_up" }` without a database. Cached for 5 minutes.

### `GET /api/option-study`

Returns how many days of option quotes are saved and when the first answer is possible, or `{ "state": "not_set_up" }` without a database.

## Testing

Run:

```bash
npm test
```

The paper-trade tests start their own temporary Postgres (PGlite), so they need no database.

## Notes and Limitations

- Yahoo Finance is the only data source.
- There are no accounts or saved watchlists yet. Anyone who opens the site can see the paper-trade log.
- Running trades are worked out from the rules, not from what you actually bought.
