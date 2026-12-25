# Strategy Signal Board

Swing-trade setups with a full plan for each trade, plus an hourly board based on the Cardona guide. This app was vibecoded for my dad lol.

- **Swing setups** (daily candles): buy limit, stop, target, sell-by date and a suggested call with delta, theta and whether it looks cheap or expensive
- **Hourly board**: seven Cardona-inspired setups with a rule-by-rule breakdown and chart overlays
- **Track record** next to every setup: how it did on past prices, compared with just holding the same stock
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

## Hourly Strategies

Calls: `PM 40 en Hora`, `Canal Bajista`, `Caida Regular/Fuerte`, `Piso Fuerte`, `Primer Gap al Alza`. Puts: `Primera Vela Roja 10am`, `PUT Canal Bajista`.

These are fixed rules based on the source guide. Drop sizes are measured against each stock's own daily range, and volume against the same hour on earlier days. The score is the share of the setup's own rules that pass; time-of-day rules are required for a match but do not add to the score.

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

## Project Structure

```text
app/
  api/analyze/route.ts     Hourly analysis for one ticker
  api/swing/route.ts       Swing setups across the watchlist
  api/watchlist/route.ts   Hourly board across the watchlist
  globals.css              Global styling
  layout.tsx               Root layout
  page.tsx                 App entry page

components/
  analyzer-client.tsx      Search, language toggle, strategy selection UI
  strategy-chart.tsx       Chart renderer
  swing-board.tsx          Swing cards, running trades and track records

lib/
  constants.ts             Strategy labels and defaults
  indicators.ts            Indicator and candle helpers
  strategy-engine.ts       Hourly strategy evaluation
  swing/                   Daily setups, options maths, calendar, backtest
  types.ts                 Shared types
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

### 2. Charting

The chart displays recent hourly candles plus annotations from the currently selected strategy.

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

## Testing

Run:

```bash
npm test
```

## Notes and Limitations

- Yahoo Finance is the only data source.
- There are no accounts, saved watchlists or email alerts yet.
- Running trades are worked out from the rules, not from what you actually bought.
