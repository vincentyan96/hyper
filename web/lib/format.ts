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
  return `${(fraction * 100).toFixed(1)}%`;
}

/** Amounts in NTD shown in 億 (100 million) for readability. */
export function formatHundredMillion(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${twoDecimals.format(value / 1e8)} 億元`;
}
