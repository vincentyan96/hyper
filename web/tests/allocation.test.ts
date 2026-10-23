import { describe, expect, it } from "vitest";

import { referenceAllocation } from "@/lib/allocation/allocation";

describe("referenceAllocation", () => {
  it("sums to 1", () => {
    for (const pePercentile of [null, 0, 0.5, 0.95]) {
      const a = referenceAllocation({ pePercentile });
      expect(a.cash + a.tw + a.us).toBeCloseTo(1);
    }
  });
  it("flags placeholder numbers", () => {
    expect(referenceAllocation({ pePercentile: 0.5 }).mock).toBe(true);
  });
});
