import { describe, expect, it } from "vitest";

import { track } from "@/lib/portfolio/tracking";

const Q = {
  "2330": { close: 1000, change_pct: 0.25 }, // previous close 800
  "0050": { close: 100, change_pct: null },
  "2317": { close: 200, change_pct: -0.2 }, // previous close 250
};

describe("track", () => {
  it("returns null with no holdings or nothing to value", () => {
    expect(track([], Q)).toBeNull();
    expect(track([{ code: "2330", shares: null }], Q)).toBeNull();
    expect(track([{ code: "9999", shares: 1000 }], Q)).toBeNull();
  });

  it("values holdings, cost, total and day profit", () => {
    const r = track(
      [
        { code: "2330", shares: 10, cost: 500 },
        { code: "2317", shares: 100, cost: 300 },
      ],
      Q,
    )!;
    expect(r.value).toBe(10 * 1000 + 100 * 200);
    expect(r.cost).toBe(5000 + 30000);
    expect(r.pnl).toBe(30000 - 35000);
    expect(r.pnl_pct).toBeCloseTo(-5000 / 35000);
    // 2330: 10 x (1000 - 800) = 2000; 2317: 100 x (200 - 250) = -5000
    expect(r.day).toBeCloseTo(-3000);
    expect(r.day_pct).toBeCloseTo(-3000 / (8000 + 25000));
    expect(r.positions.map((p) => p.code)).toEqual(["2317", "2330"]);
    expect(r.positions.reduce((s, p) => s + p.weight, 0)).toBeCloseTo(1);
  });

  it("leaves holdings without a cost out of cost and profit only", () => {
    const r = track(
      [
        { code: "2330", shares: 10, cost: 500 },
        { code: "0050", shares: 100 },
      ],
      Q,
    )!;
    expect(r.value).toBe(20000);
    expect(r.cost).toBe(5000);
    expect(r.pnl).toBe(5000);
    expect(r.missing_cost).toBe(1);
    // 0050 has no day change: day profit covers 2330 only
    expect(r.day).toBeCloseTo(2000);
    expect(r.day_pct).toBeCloseTo(0.25);
  });

  it("gives no profit when no holding has a cost", () => {
    const r = track([{ code: "0050", shares: 100 }], Q)!;
    expect(r.pnl).toBeNull();
    expect(r.pnl_pct).toBeNull();
    expect(r.day).toBeNull();
  });

  it("counts holdings left out", () => {
    const r = track(
      [
        { code: "2330", shares: 1 },
        { code: "2317", shares: null },
        { code: "9999", shares: 5 },
      ],
      Q,
    )!;
    expect(r.missing_shares).toBe(1);
    expect(r.unpriced).toBe(1);
    expect(r.positions).toHaveLength(1);
  });
});
