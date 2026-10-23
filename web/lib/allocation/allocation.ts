// Reference allocation for the home "參考持股比例" tab: cash / Taiwan stocks / US stocks as fractions
// that sum to 1. Pure function; the page passes in market data and renders the result.

export interface AllocationInput {
  /** market P/E position over the last 5 years (0–1), from market.json valuation.pe.percentile */
  pePercentile: number | null;
}

export interface Allocation {
  cash: number;
  tw: number;
  us: number;
  /** true while the numbers are placeholders, so the page can say so */
  mock: boolean;
}

// TODO: replace with real data (no cash-ratio source yet, see docs/data-sources.md A.10)
const MOCK: Allocation = { cash: 0.3, tw: 0.5, us: 0.2, mock: true };

export function referenceAllocation(input: AllocationInput): Allocation {
  // TODO: shift weight toward cash as input.pePercentile rises; the rule is not decided yet,
  // so the valuation input is accepted but not used.
  void input;
  return { ...MOCK };
}
