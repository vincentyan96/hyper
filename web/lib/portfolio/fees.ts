// Broker commission and securities transaction tax. Pure functions; rates come from config/fees.yaml.

export interface FeeRules {
  commission_rate: number;
  /** discount applied to the commission, 0–1 (0.6 = 6 折) */
  default_discount: number;
  min_fee: number;
  tax_stock: number;
  tax_etf: number;
}

export interface FeeParams extends FeeRules {
  /** the user's discount, 0–1 */
  discount: number;
}

/** A usable discount (0–1], else undefined. */
export function validDiscount(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 1
    ? Math.round(v * 10000) / 10000
    : undefined;
}

/** Commission on one trade: amount x rate x discount, rounded down, at least the minimum fee. */
export function commission(amount: number, p: FeeParams): number {
  if (!(amount > 0)) return 0;
  // a tiny epsilon keeps exact products (e.g. 1425.0000000001) from losing a yuan when floored
  return Math.max(p.min_fee, Math.floor(amount * p.commission_rate * p.discount + 1e-9));
}

/** Securities transaction tax on a sell, rounded down: 0.3% for stocks, 0.1% for ETFs. */
export function sellTax(amount: number, isEtf: boolean, p: FeeRules): number {
  if (!(amount > 0)) return 0;
  return Math.floor(amount * (isEtf ? p.tax_etf : p.tax_stock) + 1e-9);
}
