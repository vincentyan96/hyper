import { describe, expect, it } from "vitest";

import { brokerFee, type Lot, lotFee, sellTax, summarizeHolding, totals } from "@/lib/returns/costs";

const S = { discount: 0.6, minFee: 20 };
const lot = (shares: number, price: number | null, fee: number | null = null, code = "2330"): Lot => ({ id: `${code}-${shares}-${price}`, code, shares, price, fee });

describe("brokerFee", () => {
  it("rounds down after the discount", () => {
    // 980,000 x 0.1425% = 1,396.5; x 0.6 = 837.9 -> 837
    expect(brokerFee(980_000, S)).toBe(837);
  });
  it("applies the minimum fee", () => {
    // 10,000 x 0.1425% x 0.6 = 8.55 -> minimum 20
    expect(brokerFee(10_000, S)).toBe(20);
    expect(brokerFee(10_000, { discount: 0.6, minFee: 1 })).toBe(8);
  });
  it("is not thrown off by float noise on exact amounts", () => {
    const amounts = Array.from({ length: 2000 }, (_, i) => (i + 1) * 1000);
    for (const a of amounts) {
      // integer arithmetic: a x 1425 x 6 / 10,000,000
      expect(brokerFee(a, { discount: 0.6, minFee: 0 })).toBe(Math.floor((a * 1425 * 6) / 10_000_000));
      expect(sellTax(a, "stock")).toBe(Math.floor((a * 3) / 1000));
    }
  });
  it("is zero for no trade", () => {
    expect(brokerFee(0, S)).toBe(0);
  });
});

describe("sellTax", () => {
  it("uses 0.3% for stocks and 0.1% for ETFs, rounded down", () => {
    expect(sellTax(1_000_500, "stock")).toBe(3001); // 3,001.5
    expect(sellTax(1_000_500, "etf")).toBe(1000); // 1,000.5
  });
});

describe("summarizeHolding", () => {
  it("adds each lot's own fee, including the minimum fee per order", () => {
    // lot 1: 1,000 x 980 = 980,000, fee 837; lot 2: 10 x 1,000 = 10,000, fee 20 (minimum)
    const h = summarizeHolding([lot(1000, 980), lot(10, 1000)], 1000, "stock", S);
    expect(h.shares).toBe(1010);
    expect(h.buyFees).toBe(857);
    expect(h.cost).toBe(990_857);
    expect(h.avgCost).toBeCloseTo(990_857 / 1010, 6);
    expect(h.value).toBe(1_010_000);
    expect(h.unrealized).toBe(19_143);
    // sold in one order: fee 1,010,000 x 0.1425% x 0.6 = 863.55 -> 863; tax 3,030
    expect(h.sellFee).toBe(863);
    expect(h.sellTax).toBe(3030);
    expect(h.net).toBe(1_010_000 - 863 - 3030 - 990_857);
    expect(h.netPct).toBeCloseTo(15_250 / 990_857, 9);
  });
  it("uses the fee from the statement when entered", () => {
    expect(lotFee(lot(1000, 980, 500), S)).toBe(500);
    expect(summarizeHolding([lot(1000, 980, 500)], 980, "stock", S).cost).toBe(980_500);
  });
  it("uses the ETF tax rate", () => {
    expect(summarizeHolding([lot(1000, 50)], 50, "etf", S).sellTax).toBe(50);
  });
  it("has no cost when a lot has no price", () => {
    const h = summarizeHolding([lot(1000, 980), lot(500, null)], 1000, "stock", S);
    expect(h.value).toBe(1_500_000);
    expect(h.cost).toBeNull();
    expect(h.net).toBeNull();
  });
});

describe("totals", () => {
  it("sums only holdings with a complete cost and counts the rest", () => {
    const a = summarizeHolding([lot(1000, 980)], 1000, "stock", S);
    const b = summarizeHolding([lot(100, null, null, "0050")], 50, "etf", S);
    const t = totals([a, b]);
    expect(t.value).toBe(1_005_000);
    expect(t.costedValue).toBe(1_000_000);
    expect(t.cost).toBe(980_837);
    expect(t.sellCosts).toBe(a.sellFee + a.sellTax);
    expect(t.net).toBe(a.net);
    expect(t.missingCost).toBe(1);
  });
});
