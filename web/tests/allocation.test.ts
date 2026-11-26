import { describe, expect, it } from "vitest";

import { getAllocationConfig } from "@/lib/data";
import {
  type AllocationRow,
  PROFILES,
  cashPlan,
  drawdownFromHigh,
  pickRow,
  split,
  validCash,
} from "@/lib/allocation/allocation";

const ROWS: AllocationRow[] = [
  { from: 0, stock: { aggressive: 0.8, balanced: 0.6, conservative: 0.3 } },
  { from: 0.1, stock: { aggressive: 0.85, balanced: 0.65, conservative: 0.3 } },
  { from: 0.2, stock: { aggressive: 0.95, balanced: 0.75, conservative: 0.4 } },
  { from: 0.3, stock: { aggressive: 1, balanced: 0.9, conservative: 0.5 } },
];

const bars = (closes: number[]) => closes.map((close, i) => ({ date: `d${i}`, close }));

describe("drawdownFromHigh", () => {
  it("measures the last close against the highest close in the window", () => {
    const d = drawdownFromHigh(bars([100, 120, 90, 108]), 250)!;
    expect(d.high).toBe(120);
    expect(d.high_date).toBe("d1");
    expect(d.close).toBe(108);
    expect(d.drawdown).toBeCloseTo(0.1);
    expect(d.days).toBe(4);
  });
  it("only looks back `window` closes", () => {
    expect(drawdownFromHigh(bars([200, 100, 90]), 2)!.high).toBe(100);
  });
  it("is 0 at a new high and skips bad closes", () => {
    expect(drawdownFromHigh(bars([100, Number.NaN, 0, 110]), 250)!.drawdown).toBe(0);
  });
  it("returns null without data", () => {
    expect(drawdownFromHigh(null, 250)).toBeNull();
    expect(drawdownFromHigh([], 250)).toBeNull();
  });
});

describe("pickRow", () => {
  it("picks the last row whose from is at or below the drawdown", () => {
    expect(pickRow(0, ROWS)).toBe(0);
    expect(pickRow(0.0999, ROWS)).toBe(0);
    expect(pickRow(0.1, ROWS)).toBe(1); // boundary goes to the deeper row
    expect(pickRow(0.1932, ROWS)).toBe(1);
    expect(pickRow(0.2, ROWS)).toBe(2);
    expect(pickRow(0.45, ROWS)).toBe(3);
  });
  it("returns null without a drawdown or rows", () => {
    expect(pickRow(null, ROWS)).toBeNull();
    expect(pickRow(Number.NaN, ROWS)).toBeNull();
    expect(pickRow(0.1, [])).toBeNull();
  });
});

describe("split", () => {
  it("gives cash the rest of the stock share", () => {
    expect(split(ROWS[2], "balanced")).toEqual({ tw: 0.75, cash: 0.25 });
    const s = split(ROWS[3], "aggressive");
    expect(s.tw + s.cash).toBeCloseTo(1);
  });
});

describe("thresholds.yaml reference_allocation", () => {
  it("has rising rows starting at 0 with every profile", () => {
    const { rows, window_days } = getAllocationConfig();
    expect(window_days).toBeGreaterThan(0);
    expect(rows.length).toBeGreaterThan(1);
    expect(rows[0].from).toBe(0);
    rows.forEach((r, i) => {
      if (i) expect(r.from).toBeGreaterThan(rows[i - 1].from);
      for (const p of PROFILES) {
        expect(r.stock[p]).toBeGreaterThanOrEqual(0);
        expect(r.stock[p]).toBeLessThanOrEqual(1);
      }
    });
  });
});

describe("cashPlan", () => {
  it("pairs the holdings value with the split's cash share", () => {
    // 582,995 at 95 / 5 → 582,995 × 5 ÷ 95 ≈ 30,684
    const p = cashPlan(582995, 10000, { tw: 0.95, cash: 0.05 });
    expect(p.target).toBe(30684);
    expect(p.gap).toBe(10000 - 30684);
    expect(p.actual!.tw).toBeCloseTo(582995 / 592995);
    expect(p.actual!.cash).toBeCloseTo(10000 / 592995);
  });

  it("is over the split when cash exceeds the target", () => {
    const p = cashPlan(600000, 500000, { tw: 0.6, cash: 0.4 });
    expect(p.target).toBe(400000);
    expect(p.gap).toBe(100000);
  });

  it("targets no cash at 100 / 0", () => {
    const p = cashPlan(500000, 20000, split(ROWS[3], "aggressive"));
    expect(p.target).toBe(0);
    expect(p.gap).toBe(20000);
  });

  it("has no target when the split holds no stock", () => {
    expect(cashPlan(500000, 0, { tw: 0, cash: 1 }).target).toBeNull();
    expect(cashPlan(500000, 0, { tw: 0, cash: 1 }).gap).toBeNull();
  });

  it("handles empty holdings and cash", () => {
    expect(cashPlan(0, 0, { tw: 0.6, cash: 0.4 })).toEqual({ target: 0, gap: 0, actual: null });
    expect(cashPlan(0, 1000, { tw: 0.6, cash: 0.4 }).actual).toEqual({ tw: 0, cash: 1 });
  });
});

describe("validCash", () => {
  it("accepts numbers ≥ 0 and comma-grouped text", () => {
    expect(validCash("30,684")).toBe(30684);
    expect(validCash(0)).toBe(0);
    expect(validCash("12.6")).toBe(13);
  });
  it("rejects negatives and junk", () => {
    expect(validCash(-1)).toBeUndefined();
    expect(validCash("abc")).toBeUndefined();
    expect(validCash(Number.NaN)).toBeUndefined();
  });
});
