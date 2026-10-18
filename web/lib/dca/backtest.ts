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

export interface DcaParams {
  monthlyAmount: number; // NTD
  years: number;
  day: number; // day of month to buy; rolls forward to the next trading day
  reinvest: boolean;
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
}

// Fee rules (PLAN.md 4.4 / 4.7)
export const FEE_RATE = 0.001425;
export const MIN_FEE = 1; // typical minimum for regular-saving plans
export const NHI_RATE = 0.0211; // second-generation health insurance supplementary premium
export const NHI_THRESHOLD = 20000; // per single dividend payment

export function buyFee(amount: number): number {
  return Math.max(MIN_FEE, Math.floor(amount * FEE_RATE));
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
  const { dates, close } = series;
  if (dates.length === 0) return null;
  const end = dates[dates.length - 1];
  const wantedStart = addYears(end, -params.years);
  const shortHistory = dates[0] > wantedStart;
  const start = shortHistory ? dates[0] : wantedStart;

  const buys = scheduleDays(dates, start, params.day);
  if (buys.length === 0) return null;

  let shares = 0;
  let cash = 0;
  let invested = 0;
  let fees = 0;
  let dividendsReceived = 0;
  const flows: { date: string; amount: number }[] = [];

  const buyAt = (i: number, amount: number) => {
    const fee = buyFee(amount);
    if (amount <= fee) return 0;
    fees += fee;
    shares += (amount - fee) / close[i];
    return amount;
  };

  // walk days in order so dividends are paid on shares held on the ex-date
  const dividendByDate = new Map(series.dividends);
  const buySet = new Set(buys);
  for (let i = buys[0]; i < dates.length; i++) {
    const dps = dividendByDate.get(dates[i]);
    if (dps && shares > 0) {
      // shares bought on the ex-date itself do not receive the dividend
      const gross = shares * dps;
      const net = gross - nhiPremium(gross);
      dividendsReceived += net;
      if (params.reinvest) cash += net - buyAt(i, net);
      else cash += net;
    }
    if (buySet.has(i)) {
      invested += params.monthlyAmount;
      flows.push({ date: dates[i], amount: -params.monthlyAmount });
      buyAt(i, params.monthlyAmount);
    }
  }

  const value = shares * close[close.length - 1] + cash;
  flows.push({ date: end, amount: value });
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
  };
}
