import { describe, expect, it } from "vitest";

import { sortTiles, tileTone } from "@/lib/industry/map";

const row = (over: object) => ({
  industry: "x",
  count: 3,
  valuation_median: null,
  valuation_zone: null,
  revenue_yoy_median: null,
  revenue_count: 0,
  change: null,
  ...over,
});

describe("tileTone", () => {
  it("uses the valuation zone", () => {
    expect(tileTone(row({ valuation_zone: "high" }), "valuation")).toBe("high");
    expect(tileTone(row({}), "valuation")).toBe("none");
  });
  it("treats revenue growth within ±1% as flat", () => {
    expect(tileTone(row({ revenue_yoy_median: 0.009 }), "revenue_yoy")).toBe("flat");
    expect(tileTone(row({ revenue_yoy_median: 0.02 }), "revenue_yoy")).toBe("up");
    expect(tileTone(row({ revenue_yoy_median: -0.02 }), "revenue_yoy")).toBe("down");
  });
  it("uses the sign of today's change", () => {
    expect(tileTone(row({ change: 0 }), "change")).toBe("flat");
    expect(tileTone(row({ change: -0.001 }), "change")).toBe("down");
  });
});

describe("sortTiles", () => {
  it("sorts by value, missing values last", () => {
    const rows = [row({ industry: "a", change: 0.01 }), row({ industry: "b" }), row({ industry: "c", change: 0.02 })];
    expect(sortTiles(rows, "change").map((r) => r.industry)).toEqual(["c", "a", "b"]);
  });
});
