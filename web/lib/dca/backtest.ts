// Monthly dollar-cost averaging backtest. Pure functions, no I/O.
//
// Input series are on the current share basis (pipeline/build.py dca_payload), so
// splits and stock dividends need no special handling here.

export interface DcaSeries {
  code: string;
  name: string;
  as_of: string;
  dates: string[]; // trading days, ascending, "YYYY-MM-DD"
  close: number[];
  dividends: [string, number][]; // [ex-date, cash per share]
}

export interface FeeSettings {
  discount: number; // 1 = no discount, 0.6 = 6 折
  minFee: number; // NTD per order
}

export interface DcaParams {
  monthlyAmount: number; // NTD
  years: number;
  day: number; // day of month to buy; rolls forward to the next trading day
  reinvest: boolean;
  fee?: FeeSettings;
}

export interface TimelinePoint {
  date: string;
  invested: number;
  value: number;
}

export interface YearRow {
  year: number;
  invested: number; // paid in during the year
  dividends: number; // net cash dividends received during the year
  value: number; // value at the last trading day of the year (or the end)
}

export interface DcaResult {
  start: string;
  end: string;
  invested: number;
  value: number; // holdings + uninvested cash
  dividends: number; // cash dividends received, after supplementary health insurance
  fees: number;
  shares: number;
  returnRate: number; // (value - invested) / invested
  xirr: number | null;
  shortHistory: boolean;
  years: number; // actual length used
  timeline: TimelinePoint[]; // after each purchase, plus the last day
  worst: { loss: number; date: string } | null; // lowest (value - invested) / invested, if ever below 0
  purchases: number;
  monthsBelowCost: number; // purchase dates on which value was below the amount invested
  yearly: YearRow[];
}

// Fee rules (PLAN.md 4.4 / 4.7)
export const FEE_RATE = 0.001425;
export const MIN_FEE = 1; // typical minimum for regular-saving plans
export const DEFAULT_FEE: FeeSettings = { discount: 1, minFee: MIN_FEE };
export const NHI_RATE = 0.0211; // second-generation health insurance supplementary premium
export const NHI_THRESHOLD = 20000; // per single dividend payment

export function buyFee(amount: number, fee: FeeSettings = DEFAULT_FEE): number {
  // round before flooring so float noise (854.9999999) does not lose a dollar
  return Math.max(fee.minFee, Math.floor(Math.round(amount * FEE_RATE * fee.discount * 1e6) / 1e6));
}

export function nhiPremium(dividend: number): number {
  return dividend >= NHI_THRESHOLD ? Math.round(dividend * NHI_RATE) : 0;
}

function addYears(iso: string, years: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d.toISOString().slice(0, 10);
}

/** Index of the first trading day on or after `iso`, or -1. */
export function firstTradingDayOnOrAfter(dates: string[], iso: string, from = 0): number {
  let lo = from;
  let hi = dates.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] < iso) lo = mid + 1;
    else hi = mid;
  }
  return lo < dates.length ? lo : -1;
}

/** Purchase days: the `day` of each month from `start`, rolled to the next trading day. */
export function scheduleDays(dates: string[], start: string, day: number): number[] {
  const out: number[] = [];
  const end = dates[dates.length - 1];
  let year = Number(start.slice(0, 4));
  let month = Number(start.slice(5, 7));
  for (;;) {
    const target = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (target > end) break;
    if (target >= start) {
      const i = firstTradingDayOnOrAfter(dates, target, out.length ? out[out.length - 1] + 1 : 0);
      if (i === -1) break;
      if (!out.includes(i)) out.push(i);
    }
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return out;
}

/** Annualized money-weighted return. Cash flows: negative = paid in. Bisection on NPV. */
export function xirr(flows: { date: string; amount: number }[]): number | null {
  if (flows.length < 2 || !flows.some((f) => f.amount < 0) || !flows.some((f) => f.amount > 0)) return null;
  const t0 = Date.parse(flows[0].date);
  const years = flows.map((f) => (Date.parse(f.date) - t0) / (365 * 86400000));
  const npv = (r: number) => flows.reduce((sum, f, i) => sum + f.amount / Math.pow(1 + r, years[i]), 0);
  let lo = -0.99;
  let hi = 10;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (npv(lo) * npv(mid) <= 0) hi = mid;
    else lo = mid;
    if (hi - lo < 1e-9) break;
  }
  return (lo + hi) / 2;
}

export function backtest(series: DcaSeries, params: DcaParams): DcaResult | null {
  const { dates } = series;
  if (dates.length === 0) return null;
  const wantedStart = addYears(dates[dates.length - 1], -params.years);
  const shortHistory = dates[0] > wantedStart;
  return simulate(series, params, shortHistory ? dates[0] : wantedStart, dates.length - 1, shortHistory);
}

/** Run the plan from `start` (ISO date) to the trading day at `endIdx`. */
function simulate(series: DcaSeries, params: DcaParams, start: string, endIdx: number, shortHistory: boolean): DcaResult | null {
  const { dates, close } = series;
  const end = dates[endIdx];
  const fee = params.fee ?? DEFAULT_FEE;
  const buys = scheduleDays(dates.slice(0, endIdx + 1), start, params.day);
  if (buys.length === 0) return null;

  let shares = 0;
  let cash = 0;
  let invested = 0;
  let fees = 0;
  let dividendsReceived = 0;
  const flows: { date: string; amount: number }[] = [];
  const timeline: TimelinePoint[] = [];
  const yearly = new Map<number, YearRow>();
  const yearRow = (i: number) => {
    const y = Number(dates[i].slice(0, 4));
    if (!yearly.has(y)) yearly.set(y, { year: y, invested: 0, dividends: 0, value: 0 });
    return yearly.get(y)!;
  };

  const buyAt = (i: number, amount: number) => {
    const f = buyFee(amount, fee);
    if (amount <= f) return 0;
    fees += f;
    shares += (amount - f) / close[i];
    return amount;
  };

  // walk days in order so dividends are paid on shares held on the ex-date
  const dividendByDate = new Map(series.dividends);
  const buySet = new Set(buys);
  for (let i = buys[0]; i <= endIdx; i++) {
    const dps = dividendByDate.get(dates[i]);
    if (dps && shares > 0) {
      // shares bought on the ex-date itself do not receive the dividend
      const gross = shares * dps;
      const net = gross - nhiPremium(gross);
      dividendsReceived += net;
      yearRow(i).dividends += net;
      if (params.reinvest) cash += net - buyAt(i, net);
      else cash += net;
    }
    if (buySet.has(i)) {
      invested += params.monthlyAmount;
      yearRow(i).invested += params.monthlyAmount;
      flows.push({ date: dates[i], amount: -params.monthlyAmount });
      buyAt(i, params.monthlyAmount);
      timeline.push({ date: dates[i], invested, value: shares * close[i] + cash });
    }
    const lastOfYear = i === endIdx || dates[i + 1].slice(0, 4) !== dates[i].slice(0, 4);
    if (lastOfYear) yearRow(i).value = shares * close[i] + cash;
  }

  const value = shares * close[endIdx] + cash;
  if (timeline[timeline.length - 1].date !== end) timeline.push({ date: end, invested, value });
  flows.push({ date: end, amount: value });
  let worst: DcaResult["worst"] = null;
  for (const p of timeline) {
    const loss = (p.value - p.invested) / p.invested;
    if (loss < 0 && (!worst || loss < worst.loss)) worst = { loss, date: p.date };
  }
  const actualYears = (Date.parse(end) - Date.parse(dates[buys[0]])) / (365.25 * 86400000);
  return {
    start: dates[buys[0]],
    end,
    invested,
    value,
    dividends: dividendsReceived,
    fees,
    shares,
    returnRate: invested > 0 ? (value - invested) / invested : 0,
    xirr: xirr(flows),
    shortHistory,
    years: Math.round(actualYears * 10) / 10,
    timeline,
    worst,
    purchases: buys.length,
    monthsBelowCost: timeline.slice(0, buys.length).filter((p) => p.value < p.invested).length,
    yearly: [...yearly.values()],
  };
}

export interface StartSpread {
  horizon: number; // years
  count: number; // number of start months
  worst: { returnRate: number; start: string };
  median: number;
  best: { returnRate: number; start: string };
  positive: number; // start months that ended with a gain
}

/** The same plan started in every month of the history, each run for `horizon` years. */
export function startSpread(series: DcaSeries, params: DcaParams, horizon: number): StartSpread | null {
  const { dates } = series;
  if (dates.length === 0) return null;
  const runs: { returnRate: number; start: string }[] = [];
  let y = Number(dates[0].slice(0, 4));
  let m = Number(dates[0].slice(5, 7));
  for (;;) {
    const start = `${y}-${String(m).padStart(2, "0")}-01`;
    const endIso = addYears(start, horizon);
    if (endIso > dates[dates.length - 1]) break;
    // last trading day before the horizon ends
    const after = firstTradingDayOnOrAfter(dates, endIso);
    const endIdx = (after === -1 ? dates.length : after) - 1;
    // skip a first month whose purchase day comes before the data starts
    const firstBuy = `${start.slice(0, 8)}${String(params.day).padStart(2, "0")}`;
    const r = firstBuy >= dates[0] ? simulate(series, params, start, endIdx, false) : null;
    if (r) runs.push({ returnRate: r.returnRate, start: r.start });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  if (runs.length === 0) return null;
  const sorted = [...runs].sort((a, b) => a.returnRate - b.returnRate);
  const mid = sorted.length >> 1;
  return {
    horizon,
    count: runs.length,
    worst: sorted[0],
    median: sorted.length % 2 ? sorted[mid].returnRate : (sorted[mid - 1].returnRate + sorted[mid].returnRate) / 2,
    best: sorted[sorted.length - 1],
    positive: runs.filter((r) => r.returnRate > 0).length,
  };
}

/** Hypothetical future value: `monthly` paid in at each month end, compounding at `annualRate`. */
export function projection(monthly: number, years: number, annualRate: number): { year: number; invested: number; value: number }[] {
  const r = Math.pow(1 + annualRate, 1 / 12) - 1;
  const out = [{ year: 0, invested: 0, value: 0 }];
  let value = 0;
  for (let month = 1; month <= years * 12; month++) {
    value = value * (1 + r) + monthly;
    if (month % 12 === 0) out.push({ year: month / 12, invested: monthly * month, value });
  }
  return out;
}
