// The holding that rose most and the one that pulled the total down most on the latest trading day.
// Pure function; prices come from the site's own JSON.
import type { Holding } from "@/lib/portfolio/holdings";
import type { Quote } from "@/lib/portfolio/tracking";

export interface Mover {
  code: string;
  /** the day's change as a fraction */
  pct: number;
  /** change in value (shares x price change); null without a share count */
  amount: number | null;
}

/**
 * best: the largest rise in percent. worst: the largest fall in value, so a big position weighs more
 * than a small one; when no falling holding has a share count, the largest fall in percent.
 * null when nothing rose (or fell).
 */
export function movers(
  holdings: readonly Holding[],
  quotes: Readonly<Record<string, Quote | undefined>>,
): { best: Mover | null; worst: Mover | null } {
  const rows: Mover[] = [];
  for (const h of holdings) {
    const q = quotes[h.code];
    const pct = q?.change_pct;
    if (!q || !(q.close > 0) || typeof pct !== "number" || !Number.isFinite(pct) || pct <= -1) continue;
    rows.push({ code: h.code, pct, amount: h.shares ? h.shares * (q.close - q.close / (1 + pct)) : null });
  }
  const best = rows.filter((r) => r.pct > 0).sort((a, b) => b.pct - a.pct)[0] ?? null;
  const falling = rows.filter((r) => r.pct < 0);
  const counted = falling.filter((r) => r.amount !== null);
  const worst = counted.length
    ? counted.sort((a, b) => (a.amount ?? 0) - (b.amount ?? 0))[0]
    : (falling.sort((a, b) => a.pct - b.pct)[0] ?? null);
  return { best, worst };
}
