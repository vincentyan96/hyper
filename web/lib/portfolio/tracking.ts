// Holdings tracking for the home page: market value, cost, total and day profit, and each
// holding's share of the value. Pure function; prices come from the site's own JSON.
// With fees, cost includes the buy commission and profit is net of the commission and tax of
// selling everything at the latest close.
import { type FeeParams, commission, sellTax } from "@/lib/portfolio/fees";
import type { Holding } from "@/lib/portfolio/holdings";

export interface Quote {
  close: number;
  /** last day's change as a fraction; null or absent when unknown */
  change_pct?: number | null;
  /** ETFs pay the lower securities transaction tax */
  is_etf?: boolean;
}

export interface Position {
  code: string;
  shares: number;
  value: number;
  /** shares x average cost plus the buy commission; null when no cost was given */
  cost: number | null;
  /** buy commission, sell commission and sell tax at the latest close; 0 without a cost */
  buy_fee: number;
  sell_fee: number;
  sell_tax: number;
  /** value change over the last trading day; null when the change is unknown */
  day: number | null;
  /** share of the total value, 0–1 */
  weight: number;
}

export interface Tracking {
  positions: Position[];
  /** market value of every priced holding */
  value: number;
  /** total cost (with buy commission) of the holdings that have a cost */
  cost: number;
  /** fee totals over the holdings that have a cost */
  buy_fee: number;
  sell_fee: number;
  sell_tax: number;
  /** value minus sell fee and tax minus cost, over the holdings that have a cost; null when none has one */
  pnl: number | null;
  pnl_pct: number | null;
  /** value change over the last trading day, over holdings with a known change */
  day: number | null;
  day_pct: number | null;
  /** holdings counted in value but left out of cost and profit */
  missing_cost: number;
  /** listed codes with no share count */
  missing_shares: number;
  /** codes with shares but no price on this site */
  unpriced: number;
}

/** null when nothing can be valued (no holdings, or none with shares and a price). */
export function track(
  holdings: readonly Holding[],
  quotes: Readonly<Record<string, Quote | undefined>>,
  /** omitted: no fees or tax */
  fees?: FeeParams,
): Tracking | null {
  let missingShares = 0;
  let unpriced = 0;
  const raw: Omit<Position, "weight">[] = [];
  for (const h of holdings) {
    if (!(h.shares !== null && h.shares > 0)) {
      missingShares++;
      continue;
    }
    const q = quotes[h.code];
    if (!q || !(q.close > 0)) {
      unpriced++;
      continue;
    }
    const value = h.shares * q.close;
    const pct = q.change_pct;
    const day =
      typeof pct === "number" && Number.isFinite(pct) && pct > -1
        ? value - value / (1 + pct)
        : null;
    const paid = h.cost !== undefined && h.cost > 0 ? h.shares * h.cost : null;
    const buyFee = paid !== null && fees ? commission(paid, fees) : 0;
    raw.push({
      code: h.code,
      shares: h.shares,
      value,
      cost: paid !== null ? paid + buyFee : null,
      buy_fee: buyFee,
      sell_fee: paid !== null && fees ? commission(value, fees) : 0,
      sell_tax: paid !== null && fees ? sellTax(value, q.is_etf === true, fees) : 0,
      day,
    });
  }
  if (raw.length === 0) return null;

  const value = raw.reduce((s, p) => s + p.value, 0);
  const withCost = raw.filter((p) => p.cost !== null);
  const cost = withCost.reduce((s, p) => s + (p.cost ?? 0), 0);
  const sum = (k: "buy_fee" | "sell_fee" | "sell_tax") => withCost.reduce((s, p) => s + p[k], 0);
  const sellFee = sum("sell_fee");
  const tax = sum("sell_tax");
  const pnl = withCost.length
    ? withCost.reduce((s, p) => s + p.value, 0) - sellFee - tax - cost
    : null;
  const withDay = raw.filter((p) => p.day !== null);
  const day = withDay.length
    ? withDay.reduce((s, p) => s + (p.day ?? 0), 0)
    : null;
  const dayBase = withDay.reduce((s, p) => s + p.value - (p.day ?? 0), 0);

  return {
    positions: raw
      .map((p) => ({ ...p, weight: value > 0 ? p.value / value : 0 }))
      .sort((a, b) => b.value - a.value),
    value,
    cost,
    buy_fee: sum("buy_fee"),
    sell_fee: sellFee,
    sell_tax: tax,
    pnl,
    pnl_pct: pnl !== null && cost > 0 ? pnl / cost : null,
    day,
    day_pct: day !== null && dayBase > 0 ? day / dayBase : null,
    missing_cost: raw.length - withCost.length,
    missing_shares: missingShares,
    unpriced,
  };
}
