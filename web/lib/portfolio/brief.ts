// Numbers behind the home page's AI 助理 charts. Pure functions; holdings stay in this browser.
import type { Holding } from "@/lib/portfolio/holdings";
import type { Quote } from "@/lib/portfolio/tracking";

export interface Versus {
  /** change since the first day, as fractions, one per day */
  mine: number[];
  market: number[];
  /** change on the last day */
  mineDay: number;
  marketDay: number;
  /** no holding has a share count: each counted with the same amount of money on the first day */
  equal: boolean;
}

/** Today's holdings valued back over the days, beside the index. null without at least two days of prices. */
export function versusMarket(
  holdings: readonly Holding[],
  closes: Readonly<Record<string, readonly (number | null)[] | undefined>>,
  index: readonly number[],
): Versus | null {
  const n = index.length;
  if (n < 2 || !(index[0] > 0)) return null;
  const priced = holdings.flatMap((h) => {
    const c = closes[h.code];
    return c && c.length === n && c.every((v) => v !== null && v > 0) ? [{ shares: h.shares ?? 0, c: c as number[] }] : [];
  });
  const counted = priced.filter((p) => p.shares > 0);
  const equal = counted.length === 0;
  const rows = equal ? priced.map((p) => ({ units: 1 / p.c[0], c: p.c })) : counted.map((p) => ({ units: p.shares, c: p.c }));
  if (rows.length === 0) return null;
  const value = index.map((_, i) => rows.reduce((s, r) => s + r.units * r.c[i], 0));
  const since = (v: readonly number[]) => v.map((x) => x / v[0] - 1);
  const day = (v: readonly number[]) => v[n - 1] / v[n - 2] - 1;
  return { mine: since(value), market: since(index), mineDay: day(value), marketDay: day(index), equal };
}

export interface Part {
  /** null for the rest folded together */
  code: string | null;
  /** NT$ when `unit` is amount, else a fraction */
  value: number;
  pct: number | null;
  /** holdings folded into this row */
  count: number;
}

/**
 * What each holding added to the day, largest gain first. In NT$ when any holding has a share count
 * (those without are then left out), in percent when none has. Beyond `show` rows the smallest moves
 * are folded into one, for amounts only: percentages do not add up.
 */
export function contributions(
  holdings: readonly Holding[],
  quotes: Readonly<Record<string, Quote | undefined>>,
  show = 6,
): { unit: "amount" | "pct"; rows: Part[] } {
  const all = holdings.flatMap((h) => {
    const q = quotes[h.code];
    const pct = q?.change_pct;
    if (!q || !(q.close > 0) || typeof pct !== "number" || !Number.isFinite(pct) || pct <= -1) return [];
    return [{ code: h.code, pct, amount: h.shares ? h.shares * (q.close - q.close / (1 + pct)) : null }];
  });
  const unit = all.some((r) => r.amount !== null) ? "amount" : "pct";
  const rows: Part[] = all
    .filter((r) => unit === "pct" || r.amount !== null)
    .map((r) => ({ code: r.code, pct: r.pct, value: unit === "amount" ? r.amount! : r.pct, count: 1 }));
  const bySize = [...rows].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const fold = bySize.length > show;
  const kept = (fold ? bySize.slice(0, unit === "amount" ? show - 1 : show) : bySize).sort((a, b) => b.value - a.value);
  const rest = fold && unit === "amount" ? bySize.slice(show - 1) : [];
  if (rest.length) kept.push({ code: null, pct: null, value: rest.reduce((s, r) => s + r.value, 0), count: rest.length });
  return { unit, rows: kept };
}

export interface ExDate {
  date: string;
  cash: number | null;
}
export interface Dividend extends ExDate {
  code: string;
  /** shares x cash per share, before tax and fees; null when either is unknown */
  amount: number | null;
}

/** Announced ex-dividend dates of the holdings from `today` (YYYY-MM-DD) on, soonest first. */
export function dividendsAhead(holdings: readonly Holding[], ex: Readonly<Record<string, ExDate | null | undefined>>, today: string): Dividend[] {
  return holdings
    .flatMap((h) => {
      const e = ex[h.code];
      return e && e.date >= today ? [{ code: h.code, date: e.date, cash: e.cash, amount: h.shares && e.cash ? h.shares * e.cash : null }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
