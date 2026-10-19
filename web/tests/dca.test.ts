import { describe, expect, it } from "vitest";

import { backtest, buyFee, firstTradingDayOnOrAfter, nhiPremium, projection, scheduleDays, startSpread, xirr, type DcaSeries } from "@/lib/dca/backtest";

function series(dates: string[], close: number[] | number, dividends: [string, number][] = []): DcaSeries {
  return { code: "T", name: "T", as_of: dates[dates.length - 1], dates, close: Array.isArray(close) ? close : dates.map(() => close), dividends };
}

// business days between two dates (no holidays)
function bdays(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

describe("fees", () => {
  it("rounds down and applies the minimum", () => {
    expect(buyFee(5000)).toBe(7); // 7.125 -> 7
    expect(buyFee(500)).toBe(1); // 0.71 -> minimum 1
  });
  it("charges supplementary health insurance only from NT$20,000", () => {
    expect(nhiPremium(19999)).toBe(0);
    expect(nhiPremium(20000)).toBe(422);
  });
});

describe("schedule", () => {
  it("rolls a purchase day that is not a trading day forward", () => {
    // 2026-02-01 is a Sunday -> 2026-02-02; 2026-03-01 is a Sunday -> 2026-03-02
    const dates = bdays("2026-01-01", "2026-03-31");
    const idx = scheduleDays(dates, "2026-01-01", 1);
    expect(idx.map((i) => dates[i])).toEqual(["2026-01-01", "2026-02-02", "2026-03-02"]);
  });
  it("skips a holiday listed as missing from the trading calendar", () => {
    const dates = bdays("2026-02-02", "2026-02-27").filter((d) => d < "2026-02-16" || d > "2026-02-20"); // Lunar New Year
    expect(dates[firstTradingDayOnOrAfter(dates, "2026-02-16")]).toBe("2026-02-23");
  });
});

describe("xirr", () => {
  it("returns 10% for one year at 10%", () => {
    expect(xirr([{ date: "2025-01-01", amount: -1000 }, { date: "2026-01-01", amount: 1100 }])).toBeCloseTo(0.1, 4);
  });
  it("returns null without both signs", () => {
    expect(xirr([{ date: "2025-01-01", amount: -1000 }])).toBeNull();
  });
});

describe("backtest", () => {
  it("flat price: value equals invested minus fees", () => {
    const dates = bdays("2025-10-01", "2026-10-16");
    const r = backtest(series(dates, 100), { monthlyAmount: 5000, years: 1, day: 6, reinvest: true })!;
    expect(r.invested).toBe(5000 * 12);
    expect(r.fees).toBe(7 * 12);
    expect(r.value).toBeCloseTo(r.invested - r.fees, 6);
    expect(r.returnRate).toBeLessThan(0);
  });

  it("dividend reinvested buys fractional (odd-lot) shares; shares bought on the ex-date get nothing", () => {
    const dates = bdays("2025-10-01", "2026-10-16");
    const ex = "2026-03-06"; // also a purchase day
    const reinvest = backtest(series(dates, 100, [[ex, 2]]), { monthlyAmount: 5000, years: 1, day: 6, reinvest: true })!;
    const cash = backtest(series(dates, 100, [[ex, 2]]), { monthlyAmount: 5000, years: 1, day: 6, reinvest: false })!;
    // window starts 2025-10-16, so purchases before the ex-date are Nov..Feb: 4 x (5000 - 7) / 100 shares
    const held = (4 * (5000 - 7)) / 100;
    expect(cash.dividends).toBeCloseTo(held * 2, 6);
    expect(reinvest.shares).toBeCloseTo(cash.shares + (held * 2 - 1) / 100, 6);
    expect(cash.value).toBeCloseTo(cash.shares * 100 + held * 2, 6);
  });

  it("deducts health insurance on a large single dividend", () => {
    const dates = bdays("2025-10-01", "2026-10-16");
    const r = backtest(series(dates, 10, [["2026-09-01", 5]]), { monthlyAmount: 50000, years: 1, day: 6, reinvest: false })!;
    const held = (10 * (50000 - 71)) / 10; // Nov..Aug purchases (window starts 2025-10-16)
    const gross = held * 5;
    expect(gross).toBeGreaterThan(20000);
    expect(r.dividends).toBeCloseTo(gross - Math.round(gross * 0.0211), 6);
  });

  it("uses all data and flags it when history is shorter than requested", () => {
    const dates = bdays("2026-01-01", "2026-10-16");
    const r = backtest(series(dates, 50), { monthlyAmount: 5000, years: 5, day: 1, reinvest: true })!;
    expect(r.shortHistory).toBe(true);
    expect(r.start).toBe("2026-01-01");
  });

  it("handles a window shorter than one month", () => {
    const dates = bdays("2026-10-01", "2026-10-16");
    const r = backtest(series(dates, 50), { monthlyAmount: 5000, years: 1, day: 6, reinvest: true })!;
    expect(r.invested).toBe(5000);
    expect(r.start).toBe("2026-10-06");
  });

  it("rising price gives a positive annualized return", () => {
    const dates = bdays("2021-10-18", "2026-10-16");
    const close = dates.map((_, i) => 50 * Math.pow(1.0004, i));
    const r = backtest(series(dates, close), { monthlyAmount: 5000, years: 5, day: 6, reinvest: true })!;
    expect(r.xirr).toBeGreaterThan(0.05);
    expect(r.value).toBeGreaterThan(r.invested);
  });
});

describe("fee settings", () => {
  it("applies the discount and the minimum per order", () => {
    // 5,000 x 0.1425% = 7.125 -> 7; at 6 折 4.275 -> 4, but the minimum is 5
    expect(buyFee(5000)).toBe(7);
    expect(buyFee(5000, { discount: 0.6, minFee: 1 })).toBe(4);
    expect(buyFee(5000, { discount: 0.6, minFee: 5 })).toBe(5);
  });
});

describe("timeline, worst point and yearly rows", () => {
  // buys on the 6th from 2025-01; price 100, drops to 50 in March, back to 100 from May
  const dates = bdays("2025-01-01", "2025-06-30");
  const close = dates.map((d) => (d >= "2025-03-01" && d < "2025-05-01" ? 50 : 100));
  const free = { discount: 0, minFee: 0 }; // no fees, so the numbers are exact
  const r = backtest(series(dates, close), { monthlyAmount: 1000, years: 1, day: 6, reinvest: true, fee: { ...free } })!;

  it("records value after each purchase and on the last day", () => {
    expect(r.timeline.map((p) => p.invested)).toEqual([1000, 2000, 3000, 4000, 5000, 6000, 6000]);
    // Jan 10 + Feb 10 shares; March buys 20 at 50: value 40 x 50 = 2,000 vs 3,000 invested
    expect(r.timeline[2].value).toBeCloseTo(2000, 6);
  });

  it("finds the worst point and counts purchases below cost", () => {
    // March: 2,000 vs 3,000 -> -33.3%; April: 60 x 50 = 3,000 vs 4,000 -> -25%
    expect(r.worst!.loss).toBeCloseTo(-1 / 3, 9);
    expect(r.worst!.date.slice(0, 7)).toBe("2025-03");
    expect(r.monthsBelowCost).toBe(2);
  });

  it("sums the year", () => {
    expect(r.yearly).toEqual([{ year: 2025, invested: 6000, dividends: 0, value: r.value }]);
  });
});

describe("startSpread", () => {
  it("runs the plan from every start month for the horizon", () => {
    // price rises 1% per month-ish: every 1-year run gains
    const dates = bdays("2023-01-01", "2026-06-30");
    const close = dates.map((_, i) => 100 * Math.pow(1.0005, i));
    const s = startSpread(series(dates, close), { monthlyAmount: 1000, years: 1, day: 6, reinvest: true }, 1)!;
    expect(s.count).toBe(30); // starts 2023-01 .. 2025-06
    expect(s.positive).toBe(30);
    expect(s.worst.returnRate).toBeLessThanOrEqual(s.median);
    expect(s.median).toBeLessThanOrEqual(s.best.returnRate);
    expect(startSpread(series(dates, close), { monthlyAmount: 1000, years: 1, day: 6, reinvest: true }, 5)).toBeNull();
  });
});

describe("projection", () => {
  it("is the invested amount at 0% and compounds monthly otherwise", () => {
    expect(projection(1000, 2, 0).map((p) => p.value)).toEqual([0, 12000, 24000]);
    const r = Math.pow(1.05, 1 / 12) - 1;
    const expected = (1000 * (Math.pow(1 + r, 12) - 1)) / r; // annuity, paid at month end
    expect(projection(1000, 1, 0.05)[1].value).toBeCloseTo(expected, 6);
  });
});
