// Reference allocation (cash / Taiwan stocks) for the home "參考持股比例" tab and 我的持股.
// Pure functions: the TAIEX drawdown from its highest close of the last `window_days` trading
// days picks a row from pipeline/config/thresholds.yaml (reference_allocation.rows); each row
// gives the Taiwan-stock share for three profiles, cash takes the rest.

export const PROFILES = ["aggressive", "balanced", "conservative"] as const;
export type Profile = (typeof PROFILES)[number];

export interface AllocationRow {
  /** the row applies from this drawdown (0–1) up to the next row's `from` */
  from: number;
  /** Taiwan-stock share per profile, 0–1 */
  stock: Record<Profile, number>;
}

export interface AllocationConfig {
  window_days: number;
  rows: AllocationRow[];
}

export interface Drawdown {
  date: string;
  close: number;
  high: number;
  high_date: string;
  /** 1 − close / high, 0 at a new high */
  drawdown: number;
  /** trading days the high was taken over (fewer when history is shorter) */
  days: number;
}

/** Drawdown of the last close from the highest close in the last `window` closes. */
export function drawdownFromHigh(
  bars: readonly { date: string; close: number }[] | null | undefined,
  window: number,
): Drawdown | null {
  const valid = (bars ?? []).filter((b) => Number.isFinite(b.close) && b.close > 0);
  if (valid.length === 0 || window < 1) return null;
  const recent = valid.slice(-window);
  let top = recent[0];
  for (const b of recent) if (b.close >= top.close) top = b;
  const last = recent[recent.length - 1];
  return {
    date: last.date,
    close: last.close,
    high: top.close,
    high_date: top.date,
    drawdown: Math.max(0, 1 - last.close / top.close),
    days: recent.length,
  };
}

/** Index of the row for this drawdown: the last row whose `from` is at or below it. */
export function pickRow(drawdown: number | null | undefined, rows: readonly AllocationRow[]): number | null {
  if (drawdown === null || drawdown === undefined || !Number.isFinite(drawdown) || rows.length === 0)
    return null;
  let row = 0;
  rows.forEach((r, i) => {
    if (drawdown >= r.from - 1e-12) row = i;
  });
  return row;
}

/** Taiwan-stock and cash shares for one row and profile. */
export function split(row: AllocationRow, profile: Profile): { tw: number; cash: number } {
  const tw = Math.min(1, Math.max(0, row.stock[profile]));
  return { tw, cash: 1 - tw };
}

export interface CashPlan {
  /** cash the reference split pairs with this holdings value; null when the split holds no stock */
  target: number | null;
  /** cash − target: below 0 the cash is short of the split, above 0 it is over; null with no target */
  gap: number | null;
  /** the user's own split of holdings value + cash; null when both are 0 */
  actual: { tw: number; cash: number } | null;
}

/**
 * Cash the reference split pairs with the holdings value (value × cash share ÷ stock share,
 * rounded to whole yuan), how far the user's cash is from it, and the user's own split.
 * `value` is the holdings market value as shown in 持股追蹤; `cash` is what the user typed.
 */
export function cashPlan(value: number, cash: number, ref: { tw: number; cash: number }): CashPlan {
  const v = Number.isFinite(value) && value > 0 ? value : 0;
  const c = Number.isFinite(cash) && cash > 0 ? cash : 0;
  const target = ref.tw > 0 ? Math.round((v * ref.cash) / ref.tw) : null;
  const total = v + c;
  return {
    target,
    gap: target === null ? null : Math.round(c - target),
    actual: total > 0 ? { tw: v / total, cash: c / total } : null,
  };
}

/** A typed cash amount (yuan): a finite number ≥ 0, else undefined. */
export function validCash(v: unknown): number | undefined {
  const n = typeof v === "string" ? Number(v.replaceAll(",", "").trim()) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n < 1e13 ? Math.round(n) : undefined;
}
