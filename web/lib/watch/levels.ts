// Price facts for the watchlist's day / short / long-term views (佈局點). Every value is a past
// figure computed from daily candles; the page lists them as reference levels for the next
// trading day and never labels any of them as a place to buy or sell. Pure functions.

import { aggregate, atr, dmi, ema, macd, rsi, sma, type Candle } from "@/lib/kline/indicators";

/** Broker fee 0.1425% each way plus the 0.15% day-trading securities tax (before discounts). */
export const DAY_TRADE_COST = 0.001425 * 2 + 0.0015;

/** TWSE / TPEx tick size for stocks at this price. */
export function tickSize(price: number): number {
  return price < 10 ? 0.01 : price < 50 ? 0.05 : price < 100 ? 0.1 : price < 500 ? 0.5 : price < 1000 ? 1 : 5;
}

const last = <T,>(a: T[]): T => a[a.length - 1];

export interface Gap {
  date: string;
  kind: "up" | "down";
  /** the price range left untraded */
  from: number;
  to: number;
}

/** The most recent gap within `days` candles that later prices have not traded back into. */
export function openGap(c: Candle[], days = 60): Gap | null {
  const start = Math.max(1, c.length - days);
  for (let i = c.length - 1; i >= start; i--) {
    const prev = c[i - 1];
    const later = c.slice(i + 1);
    if (c[i].low > prev.high && later.every((x) => x.low > prev.high))
      return { date: c[i].date, kind: "up", from: prev.high, to: Math.min(c[i].low, ...later.map((x) => x.low)) };
    if (c[i].high < prev.low && later.every((x) => x.high < prev.low))
      return { date: c[i].date, kind: "down", from: Math.max(c[i].high, ...later.map((x) => x.high)), to: prev.low };
  }
  return null;
}

export function dayFacts(c: Candle[], vwap: (number | null)[]) {
  const n = c.length;
  const d = c[n - 1];
  const prev = c[n - 2];
  const vol20 = c.slice(-21, -1).map((x) => x.volume);
  const avg = vol20.reduce((s, v) => s + v, 0) / (vol20.length || 1);
  return {
    date: d.date,
    close: d.close,
    high: d.high,
    low: d.low,
    vwap: vwap[n - 1] ?? null,
    atr: last(atr(c)),
    volumeRatio: avg > 0 ? d.volume / avg : null,
    gap: prev ? d.open / prev.close - 1 : null,
    tick: tickSize(d.close),
    cost: DAY_TRADE_COST,
  };
}

const extreme = (c: Candle[], days: number) => {
  const w = c.slice(-days);
  return { high: Math.max(...w.map((x) => x.high)), low: Math.min(...w.map((x) => x.low)) };
};

export function shortFacts(c: Candle[]) {
  const close = c.map((x) => x.close);
  const m = macd(close);
  const d = dmi(c);
  return {
    close: last(close),
    ema20: last(ema(close, 20)),
    ema50: last(ema(close, 50)),
    dif: last(m.dif),
    signal: last(m.signal),
    hist: last(m.hist),
    rsi14: last(rsi(close, 14)),
    adx: last(d.adx),
    plusDi: last(d.plus),
    minusDi: last(d.minus),
    atr: last(atr(c)),
    range20: extreme(c, 20),
    range60: extreme(c, 60),
    gap: openGap(c),
  };
}

export function longFacts(c: Candle[]) {
  const week = aggregate(c, "week").map((x) => x.close);
  const month = aggregate(c, "month").map((x) => x.close);
  return {
    close: last(c).close,
    week13: last(sma(week, 13)),
    week26: last(sma(week, 26)),
    week52: last(sma(week, 52)),
    month12: last(sma(month, 12)),
    month24: last(sma(month, 24)),
    range250: extreme(c, 250),
  };
}

// statutory deadlines for quarterly / annual reports (month, day): Q1, Q2, Q3, annual
const REPORT_DEADLINES: [number, number][] = [[5, 15], [8, 14], [11, 14], [3, 31]];

/** The next financial-report deadline after `date` (YYYY-MM-DD). */
export function nextReportDeadline(date: string): string {
  const y = Number(date.slice(0, 4));
  const all = [y, y + 1].flatMap((yr) => REPORT_DEADLINES.map(([m, d]) => `${yr}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`));
  return all.sort().find((d) => d > date)!;
}
