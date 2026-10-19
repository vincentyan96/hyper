// Holding cost and estimated selling cost (PLAN.md 4.4). Pure functions, no storage access.
//
// Broker fee: trade value x 0.1425% x discount, rounded down to whole NTD, at least the minimum fee.
// Securities transaction tax (sell only): 0.3% for stocks, 0.1% for ETFs, rounded down to whole NTD.

export const FEE_RATE = 0.001425;
export const SELL_TAX_RATE = { stock: 0.003, etf: 0.001 } as const;
export const DEFAULT_FEE_SETTINGS: FeeSettings = { discount: 0.6, minFee: 20 };

export type Kind = keyof typeof SELL_TAX_RATE;

export interface FeeSettings {
  /** 0.6 = 6 折 */
  discount: number;
  /** minimum fee per order, NTD */
  minFee: number;
}

/** One buy order the user entered. price null = cost not entered (migrated from the shares-only list). */
export interface Lot {
  id: string;
  code: string;
  shares: number;
  price: number | null;
  /** fee from the broker statement; null = calculate from the fee settings */
  fee: number | null;
}

/** Round down to whole NTD, ignoring float noise (854.9999999 is 855). */
function floorNtd(x: number): number {
  return Math.floor(Math.round(x * 1e6) / 1e6);
}

export function brokerFee(amount: number, settings: FeeSettings): number {
  if (!(amount > 0)) return 0;
  return Math.max(floorNtd(amount * FEE_RATE * settings.discount), settings.minFee);
}

export function sellTax(amount: number, kind: Kind): number {
  if (!(amount > 0)) return 0;
  return floorNtd(amount * SELL_TAX_RATE[kind]);
}

/** Fee actually used for a lot: the entered one, else the calculated one. */
export function lotFee(lot: Lot, settings: FeeSettings): number | null {
  if (lot.price === null) return null;
  return lot.fee ?? brokerFee(lot.shares * lot.price, settings);
}

export interface HoldingSummary {
  shares: number;
  value: number;
  /** null when any lot has no price: the cost would be incomplete */
  cost: number | null;
  buyFees: number | null;
  /** cost per share including buy fees */
  avgCost: number | null;
  unrealized: number | null;
  sellFee: number;
  sellTax: number;
  /** value - selling fee - tax - cost */
  net: number | null;
  netPct: number | null;
}

/** All lots of one code, valued at `close` and sold in a single order. */
export function summarizeHolding(lots: Lot[], close: number, kind: Kind, settings: FeeSettings): HoldingSummary {
  const shares = lots.reduce((n, l) => n + l.shares, 0);
  const value = shares * close;
  const complete = lots.length > 0 && lots.every((l) => l.price !== null);
  const buyFees = complete ? lots.reduce((n, l) => n + (lotFee(l, settings) ?? 0), 0) : null;
  const cost = complete ? lots.reduce((n, l) => n + l.shares * (l.price ?? 0), 0) + (buyFees ?? 0) : null;
  const fee = brokerFee(value, settings);
  const tax = sellTax(value, kind);
  const net = cost === null ? null : value - fee - tax - cost;
  return {
    shares,
    value,
    cost,
    buyFees,
    avgCost: cost !== null && shares > 0 ? cost / shares : null,
    unrealized: cost === null ? null : value - cost,
    sellFee: fee,
    sellTax: tax,
    net,
    netPct: net !== null && cost ? net / cost : null,
  };
}

export interface PortfolioTotals {
  value: number;
  /** totals below cover only holdings whose cost is complete */
  costedValue: number;
  cost: number;
  buyFees: number;
  unrealized: number;
  sellCosts: number;
  net: number;
  netPct: number | null;
  missingCost: number;
}

export function totals(holdings: HoldingSummary[]): PortfolioTotals {
  const costed = holdings.filter((h) => h.cost !== null);
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const cost = sum(costed.map((h) => h.cost ?? 0));
  const net = sum(costed.map((h) => h.net ?? 0));
  return {
    value: sum(holdings.map((h) => h.value)),
    costedValue: sum(costed.map((h) => h.value)),
    cost,
    buyFees: sum(costed.map((h) => h.buyFees ?? 0)),
    unrealized: sum(costed.map((h) => h.unrealized ?? 0)),
    sellCosts: sum(costed.map((h) => h.sellFee + h.sellTax)),
    net,
    netPct: cost > 0 ? net / cost : null,
    missingCost: holdings.length - costed.length,
  };
}
