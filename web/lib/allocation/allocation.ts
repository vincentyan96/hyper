// Reference allocation (cash / Taiwan stocks) for the home "參考持股比例" tab and 我的持股.
// Pure function: the market P/E position picks a tier from pipeline/config/thresholds.yaml
// (reference_allocation.tiers); a higher position gives a higher cash share.

export interface AllocationTier {
  /** applies while the position is below this (0–1); null on the last tier */
  below: number | null;
  /** cash share, 0–1; Taiwan stocks take the rest */
  cash: number;
}

export interface Allocation {
  cash: number;
  tw: number;
  /** the market P/E position the tier was picked from */
  percentile: number;
  /** index of the tier used */
  tier: number;
}

export function referenceAllocation(
  pePercentile: number | null | undefined,
  tiers: readonly AllocationTier[],
): Allocation | null {
  if (pePercentile === null || pePercentile === undefined || !Number.isFinite(pePercentile))
    return null;
  if (tiers.length === 0) return null;
  let tier = tiers.findIndex((t) => t.below !== null && pePercentile < t.below);
  if (tier < 0) tier = tiers.length - 1;
  const cash = Math.min(1, Math.max(0, tiers[tier].cash));
  return { cash, tw: 1 - cash, percentile: pePercentile, tier };
}
