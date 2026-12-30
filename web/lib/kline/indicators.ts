// Candle aggregation and technical indicators for the K-line chart. Pure functions; every output
// array is aligned with its input, with null where there is not enough history yet.
// Formulas follow the common Taiwan charting conventions (KD 9-3-3, MACD 12-26-9, Wilder RSI and
// DMI, BIAS against the simple moving average).

/** Trading days of foreign holding stored per stock (pipeline CHIPS_STORE_DAYS): the chart says how far back it goes. */
export const CHIPS_STORE_DAYS = 120;

export interface Candle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  /** lots */
  volume: number;
  /** foreign net buy in lots, null when not recorded */
  foreign: number | null;
}

export type Period = "day" | "week" | "month";

/** Columns as written by the pipeline (web/public/data/kline/{code}.json). */
export interface KlineFile {
  date: string[];
  open: number[];
  high: number[];
  low: number[];
  close: number[];
  volume: number[];
  /** daily volume-weighted average price, null without turnover */
  vwap?: (number | null)[];
  foreign: (number | null)[];
}

export function toCandles(f: KlineFile): Candle[] {
  return f.date.map((date, i) => ({
    date,
    open: f.open[i],
    high: f.high[i],
    low: f.low[i],
    close: f.close[i],
    volume: f.volume[i],
    foreign: f.foreign[i] ?? null,
  }));
}

/** Monday of the date's week (dates are YYYY-MM-DD, read as UTC). */
function weekKey(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Weekly or monthly candles; each is dated by its first trading day. */
export function aggregate(daily: Candle[], period: Period): Candle[] {
  if (period === "day") return daily;
  const key = period === "week" ? weekKey : (d: string) => d.slice(0, 7);
  const out: Candle[] = [];
  let k = "";
  for (const c of daily) {
    const ck = key(c.date);
    const last = out[out.length - 1];
    if (ck !== k || !last) {
      out.push({ ...c });
      k = ck;
    } else {
      last.high = Math.max(last.high, c.high);
      last.low = Math.min(last.low, c.low);
      last.close = c.close;
      last.volume += c.volume;
      last.foreign = c.foreign === null ? last.foreign : (last.foreign ?? 0) + c.foreign;
    }
  }
  return out;
}

export function sma(values: number[], n: number): (number | null)[] {
  let sum = 0;
  return values.map((v, i) => {
    sum += v;
    if (i >= n) sum -= values[i - n];
    return i >= n - 1 ? sum / n : null;
  });
}

/** Exponential average seeded with the simple average of the first n values. */
export function ema(values: number[], n: number): (number | null)[] {
  const a = 2 / (n + 1);
  let prev: number | null = null;
  return values.map((v, i) => {
    if (i < n - 1) return null;
    prev = prev === null ? values.slice(0, n).reduce((s, x) => s + x, 0) / n : prev + a * (v - prev);
    return prev;
  });
}

/** Wilder's smoothing: first value is the plain average of n, then (prev × (n−1) + x) / n. */
function wilder(values: number[], n: number, start = 0): (number | null)[] {
  let prev: number | null = null;
  return values.map((v, i) => {
    if (i < start + n - 1) return null;
    prev = prev === null ? values.slice(start, start + n).reduce((s, x) => s + x, 0) / n : (prev * (n - 1) + v) / n;
    return prev;
  });
}

/** Stochastic KD: RSV over n candles, K and D smoothed by 1/3 from 50. */
export function kd(c: Candle[], n = 9): { k: (number | null)[]; d: (number | null)[] } {
  let k = 50;
  let d = 50;
  const ks: (number | null)[] = [];
  const ds: (number | null)[] = [];
  c.forEach((x, i) => {
    if (i < n - 1) {
      ks.push(null);
      ds.push(null);
      return;
    }
    const w = c.slice(i - n + 1, i + 1);
    const hi = Math.max(...w.map((y) => y.high));
    const lo = Math.min(...w.map((y) => y.low));
    const rsv = hi === lo ? 50 : ((x.close - lo) / (hi - lo)) * 100;
    k = (2 / 3) * k + rsv / 3;
    d = (2 / 3) * d + k / 3;
    ks.push(k);
    ds.push(d);
  });
  return { k: ks, d: ds };
}

/** MACD: DIF = EMA12 − EMA26 of the close, signal = EMA9 of DIF, histogram = DIF − signal. */
export function macd(close: number[], fast = 12, slow = 26, signal = 9) {
  const f = ema(close, fast);
  const s = ema(close, slow);
  const dif = close.map((_, i) => (f[i] !== null && s[i] !== null ? f[i]! - s[i]! : null));
  const first = dif.findIndex((v) => v !== null);
  const sig: (number | null)[] = dif.map(() => null);
  if (first >= 0) {
    const tail = ema(dif.slice(first) as number[], signal);
    tail.forEach((v, j) => (sig[first + j] = v));
  }
  const hist = dif.map((v, i) => (v !== null && sig[i] !== null ? v - sig[i]! : null));
  return { dif, signal: sig, hist };
}

/** Wilder RSI over n periods, 0–100. */
export function rsi(close: number[], n: number): (number | null)[] {
  const up = close.map((v, i) => (i === 0 ? 0 : Math.max(v - close[i - 1], 0)));
  const down = close.map((v, i) => (i === 0 ? 0 : Math.max(close[i - 1] - v, 0)));
  const au = wilder(up, n, 1);
  const ad = wilder(down, n, 1);
  return close.map((_, i) => {
    if (au[i] === null || ad[i] === null) return null;
    const total = au[i]! + ad[i]!;
    return total === 0 ? 50 : (au[i]! / total) * 100;
  });
}

/** DMI: +DI, −DI and ADX over n periods (Wilder). */
export function dmi(c: Candle[], n = 14) {
  const pdm = c.map((x, i) => {
    if (i === 0) return 0;
    const upMove = x.high - c[i - 1].high;
    const downMove = c[i - 1].low - x.low;
    return upMove > downMove && upMove > 0 ? upMove : 0;
  });
  const mdm = c.map((x, i) => {
    if (i === 0) return 0;
    const upMove = x.high - c[i - 1].high;
    const downMove = c[i - 1].low - x.low;
    return downMove > upMove && downMove > 0 ? downMove : 0;
  });
  const tr = c.map((x, i) =>
    i === 0 ? x.high - x.low : Math.max(x.high - x.low, Math.abs(x.high - c[i - 1].close), Math.abs(x.low - c[i - 1].close)),
  );
  const atr = wilder(tr, n, 1);
  const sp = wilder(pdm, n, 1);
  const sm = wilder(mdm, n, 1);
  const plus = c.map((_, i) => (atr[i] ? (sp[i]! / atr[i]!) * 100 : null));
  const minus = c.map((_, i) => (atr[i] ? (sm[i]! / atr[i]!) * 100 : null));
  const dx = c.map((_, i) => {
    if (plus[i] === null || minus[i] === null) return null;
    const s = plus[i]! + minus[i]!;
    return s === 0 ? 0 : (Math.abs(plus[i]! - minus[i]!) / s) * 100;
  });
  const first = dx.findIndex((v) => v !== null);
  const adx: (number | null)[] = dx.map(() => null);
  if (first >= 0) {
    wilder(dx.slice(first) as number[], n).forEach((v, j) => (adx[first + j] = v));
  }
  return { plus, minus, adx };
}

/** Average true range over n periods (Wilder). */
export function atr(c: Candle[], n = 14): (number | null)[] {
  const tr = c.map((x, i) =>
    i === 0 ? x.high - x.low : Math.max(x.high - x.low, Math.abs(x.high - c[i - 1].close), Math.abs(x.low - c[i - 1].close)),
  );
  return wilder(tr, n, 1);
}

/** BIAS: percentage gap between the close and its n-period simple average. */
export function bias(close: number[], n: number): (number | null)[] {
  const m = sma(close, n);
  return close.map((v, i) => (m[i] ? ((v - m[i]!) / m[i]!) * 100 : null));
}

/** On-balance volume in lots, starting from 0. */
export function obv(c: Candle[]): number[] {
  let total = 0;
  return c.map((x, i) => {
    if (i > 0) total += x.close > c[i - 1].close ? x.volume : x.close < c[i - 1].close ? -x.volume : 0;
    return total;
  });
}

/** Bollinger bands: n-period simple average ± k population standard deviations of the close. */
export function bollinger(close: number[], n = 20, k = 2) {
  const mid = sma(close, n);
  const sd = close.map((_, i) => {
    if (mid[i] === null) return null;
    const w = close.slice(i - n + 1, i + 1);
    return Math.sqrt(w.reduce((s, x) => s + (x - mid[i]!) ** 2, 0) / n);
  });
  return {
    mid,
    upper: mid.map((m, i) => (m === null ? null : m + k * sd[i]!)),
    lower: mid.map((m, i) => (m === null ? null : m - k * sd[i]!)),
  };
}

/** Williams %R over n candles: −100 (close at the low) to 0 (close at the high). */
export function williamsR(c: Candle[], n = 14): (number | null)[] {
  return c.map((x, i) => {
    if (i < n - 1) return null;
    const w = c.slice(i - n + 1, i + 1);
    const hi = Math.max(...w.map((y) => y.high));
    const lo = Math.min(...w.map((y) => y.low));
    return hi === lo ? -50 : ((hi - x.close) / (hi - lo)) * -100;
  });
}

/** CCI over n candles: (typical price − its average) ÷ (0.015 × mean absolute deviation). */
export function cci(c: Candle[], n = 20): (number | null)[] {
  const tp = c.map((x) => (x.high + x.low + x.close) / 3);
  const m = sma(tp, n);
  return tp.map((v, i) => {
    if (m[i] === null) return null;
    const md = tp.slice(i - n + 1, i + 1).reduce((s, x) => s + Math.abs(x - m[i]!), 0) / n;
    return md === 0 ? 0 : (v - m[i]!) / (0.015 * md);
  });
}

/** Momentum: close minus the close n periods earlier. */
export function momentum(close: number[], n = 10): (number | null)[] {
  return close.map((v, i) => (i >= n ? v - close[i - n] : null));
}

/** Psychological line: share of up closes in the last n periods, 0–100. */
export function psy(close: number[], n = 12): (number | null)[] {
  return close.map((_, i) => {
    if (i < n) return null;
    let up = 0;
    for (let j = i - n + 1; j <= i; j++) if (close[j] > close[j - 1]) up++;
    return (up / n) * 100;
  });
}

/** Change against the previous candle: 1 up, −1 down, 0 flat, null when either value is missing. */
export function direction(values: (number | null)[], i: number): 1 | -1 | 0 | null {
  const v = values[i];
  const p = i > 0 ? values[i - 1] : null;
  if (v === null || v === undefined || p === null || p === undefined) return null;
  return v > p ? 1 : v < p ? -1 : 0;
}
