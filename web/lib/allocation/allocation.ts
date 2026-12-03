// Reference allocation (cash / Taiwan stocks) for the home "參考持股比例" tab.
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

/**
 * Cash the reference split pairs with the holdings value: value × cash share ÷ stock share,
 * rounded to whole yuan. `value` is the 持股市值 shown in 持股追蹤. null when the split holds no
 * stock (no amount of cash maps to it) or the value is not positive.
 */
export function cashFor(value: number, ref: { tw: number; cash: number }): number | null {
  if (!(Number.isFinite(value) && value > 0) || !(ref.tw > 0)) return null;
  return Math.round((value * ref.cash) / ref.tw);
}
