// Number formatting: thousands separators, percentages with one decimal.

const integer = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("zh-TW", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat("zh-TW", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatNumber(value: number | null | undefined, decimals: 0 | 2 = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return decimals === 0 ? integer.format(value) : twoDecimals.format(value);
}

export function formatOneDecimal(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return oneDecimal.format(value);
}

export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return Math.abs(value) >= 1000 ? integer.format(value) : twoDecimals.format(value);
}

export function formatPercent(fraction: number | null | undefined): string {
  if (fraction === null || fraction === undefined || Number.isNaN(fraction)) return "—";
  const v = (fraction * 100).toFixed(1);
  return `${v === "-0.0" ? "0.0" : v}%`; // a tiny loss rounds to zero, without a sign
}

/** Amounts in NTD shown in 億 (100 million) for readability. */
export function formatHundredMillion(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${twoDecimals.format(value / 1e8)} 億元`;
}

/** Signed percentage with one decimal: +1.2% / -3.4% / 0.0%. */
export function formatSignedPercent(fraction: number | null | undefined): string {
  if (fraction === null || fraction === undefined || Number.isNaN(fraction)) return "—";
  const v = (fraction * 100).toFixed(1);
  return `${fraction > 0 && v !== "0.0" ? "+" : ""}${v === "-0.0" ? "0.0" : v}%`;
}

/** Signed whole number with thousands separators: +1,564 / -60,094. */
export function formatSigned(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const r = Math.round(value);
  return `${r > 0 ? "+" : ""}${integer.format(r)}`;
}
