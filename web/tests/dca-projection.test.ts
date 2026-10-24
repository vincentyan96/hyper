import { describe, expect, it } from "vitest";

import { amountAt, annualizedTotalReturn, positionOf, scenario, trailingYield } from "@/lib/dca/projection";
import type { DcaSeries } from "@/lib/dca/backtest";

const series = (close: number[], dates: string[], dividends: [string, number][] = []): DcaSeries => ({
  code: "T", name: "T", as_of: dates[dates.length - 1], dates, close, dividends,
});

describe("annualizedTotalReturn", () => {
  it("doubles in two years: 41.4% a year", () => {
    const r = annualizedTotalReturn(series([100, 141, 200], ["2020-01-01", "2021-01-01", "2022-01-01"]))!;
    expect(r.years).toBeCloseTo(2, 2);
    expect(r.rate).toBeCloseTo(Math.SQRT2 - 1, 3);
  });
  it("adds a reinvested dividend once, on top of the unadjusted price", () => {
    // flat price, one 10% dividend: total growth 1.1 over ~2 years
    const r = annualizedTotalReturn(series([100, 100, 100], ["2020-01-01", "2021-01-01", "2022-01-01"], [["2021-01-01", 10]]))!;
    expect(Math.pow(1 + r.rate, r.years)).toBeCloseTo(1.1, 6);
  });
  it("uses at most maxYears and needs a year", () => {
    const s = series([50, 100, 200], ["2010-01-01", "2020-01-01", "2022-01-01"]);
    expect(annualizedTotalReturn(s, 3)!.years).toBeCloseTo(2, 2);
    expect(annualizedTotalReturn(series([1, 2], ["2022-01-01", "2022-06-01"]))).toBeNull();
  });
});

describe("trailingYield", () => {
  it("adds up the last year's dividends", () => {
    const s = series([100, 50], ["2021-01-01", "2022-01-01"], [["2020-06-01", 9], ["2021-03-01", 1], ["2021-09-01", 1.5]]);
    expect(trailingYield(s)).toBeCloseTo(2.5 / 50);
  });
});

describe("scenario", () => {
  it("at 0% the value is what was invested", () => {
    const s = scenario(1000, 2, 0, 0, true);
    expect(s[2]).toEqual({ year: 2, invested: 24000, value: 24000, dividends: 0 });
  });
  it("paying dividends out moves them from the value to the dividend total", () => {
    const re = scenario(1000, 10, 0.06, 0.04, true)[10];
    const out = scenario(1000, 10, 0.06, 0.04, false)[10];
    expect(out.value).toBeLessThan(re.value);
    expect(out.dividends).toBeGreaterThan(0);
    // without compounding of the paid-out part the total is lower than reinvesting
    expect(out.value + out.dividends).toBeLessThan(re.value);
  });
});

describe("amount slider", () => {
  it("spans 1,000 to 1,000,000 on a log scale", () => {
    expect(amountAt(0)).toBe(1000);
    expect(amountAt(1000)).toBe(1_000_000);
    expect(amountAt(500)).toBe(32000);
  });
  it("round-trips typed amounts", () => {
    for (const a of [1000, 10000, 50000, 1_000_000]) expect(amountAt(positionOf(a))).toBeCloseTo(a, -Math.floor(Math.log10(a)) + 1);
  });
});
