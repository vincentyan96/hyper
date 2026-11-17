import { describe, expect, it } from "vitest";

import { commission, sellTax, validDiscount } from "@/lib/portfolio/fees";

const P = {
  commission_rate: 0.001425,
  default_discount: 0.6,
  min_fee: 20,
  tax_stock: 0.003,
  tax_etf: 0.001,
  discount: 0.6,
};

describe("commission", () => {
  it("applies rate and discount, rounded down", () => {
    // 1,000,000 x 0.1425% x 0.6 = 855
    expect(commission(1_000_000, P)).toBe(855);
    // 123,456 x 0.1425% x 0.6 = 105.55... -> 105
    expect(commission(123_456, P)).toBe(105);
    expect(commission(1_000_000, { ...P, discount: 1 })).toBe(1425);
  });
  it("never goes below the minimum fee", () => {
    // 10,000 x 0.1425% x 0.6 = 8.55 -> 20
    expect(commission(10_000, P)).toBe(20);
    expect(commission(0, P)).toBe(0);
  });
});

describe("sellTax", () => {
  it("charges 0.3% on stocks and 0.1% on ETFs, rounded down", () => {
    expect(sellTax(1_000_000, false, P)).toBe(3000);
    expect(sellTax(1_000_000, true, P)).toBe(1000);
    expect(sellTax(12_345, false, P)).toBe(37);
  });
});

describe("validDiscount", () => {
  it("accepts (0, 1] only", () => {
    expect(validDiscount(0.28)).toBe(0.28);
    expect(validDiscount(1)).toBe(1);
    expect(validDiscount(0)).toBeUndefined();
    expect(validDiscount(6)).toBeUndefined();
    expect(validDiscount(Number.NaN)).toBeUndefined();
  });
});
