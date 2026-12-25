# Do cheap options help?

Written on 2026-12-25, before any data existed. The rules live in `lib/option-study/study.ts`. If a rule or number here changes after results have been seen, the test has to start again with new data.

## Question

If you buy the call this site suggests on a day it looks **cheap**, do you do better than buying the calls that look normal or expensive on the same day?

The labels are the ones on the site: implied volatility divided by how much the stock moved over the past year. Below 0.9 is cheap, above 1.3 is expensive.

## What counts as one purchase

- **Which option:** the one the site suggests, a call about 45 days out with the strike closest to the stock price. One per stock per day.
- **Label:** from the trading day *before* the purchase, just as a card is read after the close and bought the next day. Using the same quote for the label and the price would make any misquote look like a bargain.
- **Buy** at the ask.
- **Sell** at the bid 10 trading days later. If there is no bid that day, the next two trading days are tried. If sellers ask a price but nobody bids through all three days, the option counts as worth nothing.
- **Left out, and counted in the report:** purchases with a spread above 10% (the site already warns against those), purchases across a stock split, and purchases with no quotes at all on the selling days.

## What is measured

The **option part**: profit as a percentage of what was paid, after removing what the stock's own move earned. Each day, the gain from holding `delta` shares, minus 4% yearly interest on them, is subtracted. A stock that simply climbs therefore does not make its options look good. The plain return is reported too, but does not decide anything.

The answer is the average difference in the option part between cheap options and all other options **bought on the same day**, so a good or bad week for the whole market cancels out. Days with only one kind of option are not used.

"Expensive against the others" is measured the same way as a side question.

## Overlapping days

Purchases on neighbouring days share most of their holding time, so they are not separate proof. All purchases in the same two weeks count as one piece of evidence, as in the backtest. Neighbouring two-week periods still share some days, so that overlap is added to the uncertainty as well. With few periods, the bars below are raised (Student's t).

## When there is an answer

No verdict before all of these:

- 13 two-week periods with something to compare, about six months
- 100 purchases on each side
- 8 different stocks on each side

Then:

| Verdict | Needs |
|---|---|
| Helps / Hurts | The difference clears the strict bar (about 99.7%) and still clears 95% when any single stock is removed |
| Leans better / worse | Clears 95% only. Treated as not proven |
| No useful difference | The whole 95% range is within 5 points of what was paid |
| Unclear | Anything else. Keep recording |

Look at 6 months, then at 12. Checking more often makes a lucky result more likely.

## How well this works on made-up data

- **No effect, but the cheap stocks climb strongly** (420 made-up markets of about 7 months): 91% "no useful difference", 0.5% a false "helps", 1.2% a false "hurts".
- **A real effect of about 14 points:** found every time in 60 markets.
- **A small effect takes longer.** In a rougher simulation with noisier results, a 5-point effect was proven in about a quarter of cases at six months and half at one year. Real noise is unknown until there is data.

## Known limits

- Six months is one kind of market. The answer may not hold in a different one.
- The watchlist has 23 stocks, and the label often sticks to a stock for months. If nearly all of them look cheap at once, as on 2026-12-24, few are left to compare against.
- It tests choosing between options on the same day. It does not test waiting for a cheaper day.
- Quotes come from Yahoo and may be about 15 minutes behind the stock price, which adds noise. Dividends are ignored.
- It tests every day's suggested option, not only days when a setup triggered, because setups are too rare to judge on their own.

## What is saved

Once per trading day, for each of the 23 stocks: the stock price, last close, 20, 60 and 252-day volatility, next earnings date, and calls in up to three expirations 30 to 75 days out, at strikes near −10%, −5%, −2.5%, 0, +2.5%, +5% and +10% from the price. Each has its raw bid, ask, open interest and volume. A contract is followed for 12 trading days after it was last picked. The raw quotes allow "cheap" to be defined differently later, but a new definition is a new test.

Size: about 1,700 quotes a day and 45 MB a year, estimated from a year of real price moves on the watchlist.
