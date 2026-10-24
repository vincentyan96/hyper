// Assumed-return projection for the DCA calculator and the stock's own past total return, shown
// beside it as a reference only (PLAN.md 4.7: never the default). Pure functions.

import type { DcaSeries } from "./backtest";

const DAY_MS = 86_400_000;

/**
 * The stock's annualized total return over up to `maxYears`, buying one share on the first day
 * and reinvesting each cash dividend at that day's close. Prices and dividends are both on the
 * current share basis (splits and stock dividends divided out) and the price is NOT a
 * dividend-adjusted price, so dividends are counted once. Null with under a year of history.
 */
export function annualizedTotalReturn(s: DcaSeries, maxYears = 10): { years: number; rate: number } | null {
  const n = s.dates.length;
  if (n < 2) return null;
  const endMs = Date.parse(s.dates[n - 1]);
  const startMs = endMs - maxYears * 365.25 * DAY_MS;
  const first = s.dates.findIndex((d) => Date.parse(d) >= startMs);
  const years = (endMs - Date.parse(s.dates[first])) / (365.25 * DAY_MS);
  if (years < 1) return null;
  const closeOn = new Map(s.dates.map((d, i) => [d, s.close[i]]));
  let units = 1;
  for (const [date, cash] of s.dividends) {
    if (date <= s.dates[first] || date > s.dates[n - 1]) continue;
    // the ex-date's close, or the next trading day's when the ex-date is missing
    const price = closeOn.get(date) ?? s.close[s.dates.findIndex((d) => d >= date)];
    if (price > 0) units *= 1 + cash / price;
  }
  const growth = (units * s.close[n - 1]) / s.close[first];
  return { years, rate: Math.pow(growth, 1 / years) - 1 };
}

/** Cash dividends of the last 365 days ÷ the last close. */
export function trailingYield(s: DcaSeries): number {
  const n = s.dates.length;
  if (n === 0 || !(s.close[n - 1] > 0)) return 0;
  const since = new Date(Date.parse(s.dates[n - 1]) - 365 * DAY_MS).toISOString().slice(0, 10);
  const cash = s.dividends.filter(([d]) => d > since && d <= s.dates[n - 1]).reduce((sum, [, v]) => sum + v, 0);
  return cash / s.close[n - 1];
}

export interface ScenarioYear {
  year: number;
  invested: number;
  value: number;
  /** dividends paid out so far (0 when reinvested) */
  dividends: number;
}

/**
 * Monthly investing at an assumed annual total return `rate`, of which `dividendYield` comes as
 * cash dividends. Reinvested, the whole return compounds; paid out, the holding grows at the
 * price part only and the dividends are added up separately. Invested at each month's end.
 */
export function scenario(monthly: number, years: number, rate: number, dividendYield: number, reinvest: boolean): ScenarioYear[] {
  const priceRate = reinvest ? rate : rate - dividendYield;
  const g = Math.pow(1 + priceRate, 1 / 12) - 1;
  const d = reinvest ? 0 : dividendYield / 12;
  const out: ScenarioYear[] = [{ year: 0, invested: 0, value: 0, dividends: 0 }];
  let value = 0;
  let dividends = 0;
  for (let month = 1; month <= years * 12; month++) {
    dividends += value * d;
    value = value * (1 + g) + monthly;
    if (month % 12 === 0) out.push({ year: month / 12, invested: monthly * month, value, dividends });
  }
  return out;
}

export const AMOUNT_MIN = 1_000;
export const AMOUNT_MAX = 1_000_000;

/** Slider position 0–1000 → amount on a log scale, rounded to two significant digits. */
export function amountAt(pos: number): number {
  const raw = AMOUNT_MIN * Math.pow(AMOUNT_MAX / AMOUNT_MIN, Math.min(Math.max(pos, 0), 1000) / 1000);
  const step = Math.pow(10, Math.floor(Math.log10(raw)) - 1);
  return Math.min(AMOUNT_MAX, Math.max(AMOUNT_MIN, Math.round(raw / step) * step));
}

/** Inverse of amountAt, for placing the thumb at a typed amount. */
export function positionOf(amount: number): number {
  const a = Math.min(Math.max(amount, AMOUNT_MIN), AMOUNT_MAX);
  return Math.round((Math.log(a / AMOUNT_MIN) / Math.log(AMOUNT_MAX / AMOUNT_MIN)) * 1000);
}
