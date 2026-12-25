import { expectedClose, type MarketClock } from "@/lib/market-clock";
import { addTradingDays } from "@/lib/swing/calendar";
import { formatDate, type Locale } from "@/lib/swing/copy";
import type { OpenSwingTrade, SwingBoardResponse, SwingCard, SwingSetupId } from "@/lib/swing/types";
import { UI_COPY, whenLabel } from "@/lib/ui-copy";

interface TradeBase {
  key: string;
  symbol: string;
  setupId: SwingSetupId;
  /** Buy day and last possible sell day. */
  start: string;
  end: string;
  stop: number;
  target: number;
}

/** A new setup or a running trade, in the shape the calendar and the plan share. */
export type CalendarTrade =
  | (TradeBase & { kind: "new"; card: SwingCard; missed: boolean })
  | (TradeBase & { kind: "running"; trade: OpenSwingTrade });

/** True once the open the plan wanted to buy at has passed. */
function missedOpen(buyDate: string, clock: MarketClock): boolean {
  return clock.today > buyDate || (clock.today === buyDate && clock.phase !== "before_open");
}

/** New setups first, then running trades by sell date. */
export function listTrades(board: SwingBoardResponse, clock: MarketClock): CalendarTrade[] {
  const fresh = board.cards.map((card): CalendarTrade => {
    const start = addTradingDays(card.signalDate, 1);
    return {
      kind: "new",
      key: `new-${card.symbol}-${card.setupId}`,
      symbol: card.symbol,
      setupId: card.setupId,
      start,
      end: card.exitDate,
      stop: card.plan.stop,
      target: card.plan.target,
      card,
      missed: missedOpen(start, clock),
    };
  });
  const running = board.openTrades.map((trade): CalendarTrade => ({
    kind: "running",
    key: `running-${trade.symbol}-${trade.setupId}`,
    symbol: trade.symbol,
    setupId: trade.setupId,
    start: trade.entryDate,
    end: trade.exitDate,
    stop: trade.stop,
    target: trade.target,
    trade,
  }));
  return [...fresh, ...running.sort((left, right) => left.end.localeCompare(right.end))];
}

function joinSymbols(trades: CalendarTrade[], locale: Locale): string {
  return new Intl.ListFormat(locale, { type: "conjunction" }).format([...new Set(trades.map((trade) => trade.symbol))]);
}

/** The page's headline: what to do today, then the next date that matters. */
export function describeToday(trades: CalendarTrade[], clock: MarketClock, locale: Locale): string {
  const copy = UI_COPY[locale];
  const when = (dateKey: string) => whenLabel(dateKey, clock.today, locale);
  const fresh = trades.filter((trade) => trade.kind === "new");
  const running = trades.filter((trade) => trade.kind === "running");
  const dueToday = clock.phase === "after_close" ? [] : running.filter((trade) => trade.end <= clock.today);
  const later = running.filter((trade) => trade.end > clock.today);
  const sentences: string[] = [];

  if (dueToday.length > 0) {
    sentences.push(copy.sellToday(joinSymbols(dueToday, locale)));
  }

  const [first] = fresh;
  if (fresh.length === 1) {
    sentences.push(
      first.missed ? copy.oneMissed(first.symbol) : copy.oneNew(first.symbol, when(first.start), when(first.end)),
    );
  } else if (fresh.length > 1) {
    sentences.push(first.missed ? copy.manyMissed(fresh.length) : copy.manyNew(fresh.length, when(first.start)));
  } else if (dueToday.length === 0) {
    if (running.length === 0) {
      return copy.nothingAtAll;
    }
    sentences.push(copy.nothingNew);
    if (later.length > 0) {
      const next = later.filter((trade) => trade.end === later[0].end);
      sentences.push(copy.nextSale(joinSymbols(next, locale), when(later[0].end)));
    }
  }
  return sentences.join(" ");
}

/** Which close the page describes and when it is checked again. */
export function describeStatus(board: SwingBoardResponse, clock: MarketClock, locale: Locale): string {
  const copy = UI_COPY[locale];
  const next = formatDate(clock.nextCheck, locale);
  const market =
    clock.phase === "after_close" && board.asOf < clock.today
      ? copy.market.checking
      : clock.phase === "closed_day" || clock.phase === "after_close"
        ? copy.market[clock.phase](next)
        : copy.market[clock.phase];
  return `${copy.checked(board.symbolsScanned, formatDate(board.asOf, locale))} ${market}`;
}

/** A warning when Yahoo has not delivered a close that should be in by now. */
export function describeStale(board: SwingBoardResponse, now: number, locale: Locale): string | null {
  const expected = expectedClose(now);
  return board.asOf < expected
    ? UI_COPY[locale].stale(formatDate(board.asOf, locale), formatDate(expected, locale))
    : null;
}
