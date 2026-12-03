import { describe, expect, it } from "vitest";

import { getAllocationConfig } from "@/lib/data";
import {
  type AllocationRow,
  PROFILES,
  cashFor,
  drawdownFromHigh,
  pickRow,
  split,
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

describe("cashFor", () => {
  it("pairs the holdings value with the split's cash share", () => {
    // 1,761,667 at 85 / 15 → 1,761,667 × 15 ÷ 85 ≈ 310,882
    expect(cashFor(1761667, { tw: 0.85, cash: 0.15 })).toBe(310882);
    expect(cashFor(582995, { tw: 0.95, cash: 0.05 })).toBe(30684);
    expect(cashFor(600000, { tw: 0.6, cash: 0.4 })).toBe(400000);
  });

  it("pairs no cash at 100 / 0", () => {
    expect(cashFor(500000, split(ROWS[3], "aggressive"))).toBe(0);
  });

  it("has no amount when the split holds no stock or there is no value", () => {
    expect(cashFor(500000, { tw: 0, cash: 1 })).toBeNull();
    expect(cashFor(0, { tw: 0.6, cash: 0.4 })).toBeNull();
    expect(cashFor(Number.NaN, { tw: 0.6, cash: 0.4 })).toBeNull();
  });
});
