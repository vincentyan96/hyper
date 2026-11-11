import { describe, expect, it } from "vitest";

import { getAllocationTiers } from "@/lib/data";
import { type AllocationTier, referenceAllocation } from "@/lib/allocation/allocation";

const TIERS: AllocationTier[] = [
  { below: 0.2, cash: 0.1 },
  { below: 0.4, cash: 0.2 },
  { below: 0.6, cash: 0.3 },
  { below: 0.8, cash: 0.4 },
  { below: null, cash: 0.5 },
];

describe("referenceAllocation", () => {
  it("picks the tier by market P/E position", () => {
    expect(referenceAllocation(0, TIERS)?.cash).toBe(0.1);
    expect(referenceAllocation(0.19, TIERS)?.cash).toBe(0.1);
    expect(referenceAllocation(0.2, TIERS)?.cash).toBe(0.2); // boundary goes to the higher tier
    expect(referenceAllocation(0.5, TIERS)?.cash).toBe(0.3);
    expect(referenceAllocation(0.79, TIERS)?.cash).toBe(0.4);
    expect(referenceAllocation(0.8465, TIERS)?.cash).toBe(0.5);
    expect(referenceAllocation(1, TIERS)?.cash).toBe(0.5);
  });
  it("sums to 1", () => {
    for (const p of [0, 0.3, 0.55, 0.95]) {
      const a = referenceAllocation(p, TIERS)!;
      expect(a.cash + a.tw).toBeCloseTo(1);
    }
  });
  it("returns null without a position or tiers", () => {
    expect(referenceAllocation(null, TIERS)).toBeNull();
    expect(referenceAllocation(undefined, TIERS)).toBeNull();
    expect(referenceAllocation(Number.NaN, TIERS)).toBeNull();
    expect(referenceAllocation(0.5, [])).toBeNull();
  });
  it("reads tiers from thresholds.yaml, rising cash with position", () => {
    const tiers = getAllocationTiers();
    expect(tiers.length).toBeGreaterThan(1);
    expect(tiers[tiers.length - 1].below).toBeNull();
    for (let i = 1; i < tiers.length; i++) expect(tiers[i].cash).toBeGreaterThanOrEqual(tiers[i - 1].cash);
  });
});
