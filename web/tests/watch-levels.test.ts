import { describe, expect, it } from "vitest";

import type { Candle } from "@/lib/kline/indicators";
import { DAY_TRADE_COST, dayFacts, longFacts, nextReportDeadline, openGap, shortFacts, tickSize } from "@/lib/watch/levels";

const day = (i: number, o: number, h: number, l: number, c: number, v = 100): Candle => ({
  date: new Date(Date.UTC(2024, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: o, high: h, low: l, close: c, volume: v, foreign: null,
});

describe("tick size and cost", () => {
  it("follows the exchange's price steps", () => {
    expect([9, 20, 80, 300, 800, 1200].map(tickSize)).toEqual([0.01, 0.05, 0.1, 0.5, 1, 5]);
  });
  it("day-trade cost is 0.435% before discounts", () => expect(DAY_TRADE_COST).toBeCloseTo(0.00435));
});

describe("openGap", () => {
  it("finds an unfilled gap up", () => {
    const c = [day(0, 10, 11, 9, 10), day(1, 13, 14, 12, 13), day(2, 13, 15, 12.5, 14)];
    expect(openGap(c)).toEqual({ date: c[1].date, kind: "up", from: 11, to: 12 });
  });
  it("ignores a gap that was filled", () => {
    const c = [day(0, 10, 11, 9, 10), day(1, 13, 14, 12, 13), day(2, 12, 13, 10.5, 11)];
    expect(openGap(c)).toBeNull();
  });
  it("finds a gap down", () => {
    const c = [day(0, 10, 11, 9, 10), day(1, 8, 8.5, 7, 8)];
    expect(openGap(c)).toEqual({ date: c[1].date, kind: "down", from: 8.5, to: 9 });
  });
});

describe("facts", () => {
  const c = Array.from({ length: 300 }, (_, i) => day(i, 100 + i, 101 + i, 99 + i, 100 + i, i === 299 ? 300 : 100));
  it("day view uses the last candle and its gap", () => {
    const f = dayFacts(c, c.map(() => 50));
    expect(f.high).toBe(400);
    expect(f.vwap).toBe(50);
    expect(f.volumeRatio).toBe(3);
    expect(f.gap).toBeCloseTo(399 / 398 - 1);
  });
  it("short view ranges", () => {
    const f = shortFacts(c);
    expect(f.range20).toEqual({ high: 400, low: 379 });
    expect(f.ema20!).toBeLessThan(f.close);
  });
  it("long view averages", () => {
    const f = longFacts(c);
    expect(f.week13).not.toBeNull();
    expect(f.range250.high).toBe(400);
  });
});

describe("nextReportDeadline", () => {
  it("rolls to the next deadline", () => {
    expect(nextReportDeadline("2026-10-22")).toBe("2026-11-14");
    expect(nextReportDeadline("2026-11-14")).toBe("2027-03-31");
    expect(nextReportDeadline("2026-04-01")).toBe("2026-05-15");
  });
});
