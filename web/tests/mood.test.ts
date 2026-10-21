import { describe, expect, it } from "vitest";

import { MOOD_RULES, mood, moodOf } from "@/lib/status/moodRules";

describe("moodOf", () => {
  it("reads higher-is-better values", () => {
    const r = { better: "higher", good: 10, bad: -10 } as const;
    expect(moodOf(11, r)).toBe("green");
    expect(moodOf(10, r)).toBe("yellow");
    expect(moodOf(-10, r)).toBe("yellow");
    expect(moodOf(-11, r)).toBe("red");
  });
  it("reads lower-is-better values", () => {
    expect(mood("us_vix", 14)).toBe("green");
    expect(mood("us_vix", 20)).toBe("yellow");
    expect(mood("us_vix", 26)).toBe("red");
    expect(mood("market_pe", 0.905)).toBe("red");
    expect(mood("market_pe", 0.1)).toBe("green");
  });
  it("has no reading without a value", () => {
    expect(mood("foreign_net", null)).toBeNull();
    expect(mood("foreign_net", undefined)).toBeNull();
  });
  it("reads the institutional net buy in NTD", () => {
    expect(mood("foreign_net", -795.4e8)).toBe("red");
    expect(mood("trust_net", 187.6e8)).toBe("green");
    expect(mood("futures_oi", -89748)).toBe("red");
  });
  it("keeps good and bad on the right sides", () => {
    for (const r of Object.values(MOOD_RULES)) {
      if (r.better === "higher") expect(r.good).toBeGreaterThanOrEqual(r.bad);
      else expect(r.good).toBeLessThanOrEqual(r.bad);
    }
  });
});
