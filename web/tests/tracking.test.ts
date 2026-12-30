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

  it("adds the buy commission to cost and deducts the sell commission and tax", () => {
    const fees = {
      commission_rate: 0.001425,
      default_discount: 0.6,
      min_fee: 20,
      tax_stock: 0.003,
      tax_etf: 0.001,
      discount: 0.6,
    };
    const r = track(
      [
        { code: "2330", shares: 1000, cost: 500 }, // paid 500,000, value 1,000,000
        { code: "0050", shares: 100, cost: 90 }, // paid 9,000, value 10,000 (ETF)
        { code: "2317", shares: 100 }, // no cost: no buy fee, still sell costs
      ],
      { ...Q, "0050": { close: 100, change_pct: null, is_etf: true } },
      fees,
    )!;
    // buy: 500,000 -> 427; 9,000 -> 20 (minimum)
    expect(r.buy_fee).toBe(427 + 20);
    expect(r.cost).toBe(500_000 + 427 + 9_000 + 20);
    // sell: 1,000,000 -> 855; 10,000 -> 20; 20,000 (2317) -> 20; tax 3,000 + 10 (ETF) + 60
    expect(r.sell_fee).toBe(855 + 20 + 20);
    expect(r.sell_tax).toBe(3000 + 10 + 60);
    expect(r.pnl).toBe(1_010_000 - 875 - 3010 - 509_447);
    expect(r.pnl_pct).toBeCloseTo(r.pnl! / 509_447);
    // market value is net of every holding's sell costs, like a broker's reference value
    expect(r.gross).toBe(1_030_000);
    expect(r.value).toBe(1_030_000 - 895 - 3070);
    const p2317 = r.positions.find((p) => p.code === "2317")!;
    expect(p2317.value).toBe(20_000 - 20 - 60);
    expect(r.positions.reduce((s, p) => s + p.weight, 0)).toBeCloseTo(1);
  });

  it("adds no buy commission when the amount paid is known", () => {
    const fees = { commission_rate: 0.001425, default_discount: 0.6, min_fee: 20, tax_stock: 0.003, tax_etf: 0.001, discount: 0.6 };
    const r = track([{ code: "2330", shares: 1000, total: 500_427 }], { "2330": { close: 1000 } }, fees)!;
    expect(r.cost).toBe(500_427);
    expect(r.buy_fee).toBe(0);
    expect(r.pnl).toBe(1_000_000 - 855 - 3000 - 500_427);
  });
});
