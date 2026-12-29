import { describe, expect, it } from "vitest";

import { changeTo, linePaths, rangePoints, type ClosePoint } from "@/lib/indexRanges";

const daily: ClosePoint[] = Array.from({ length: 300 }, (_, i) => [`d${i}`, 100 + i]);
const weekly: ClosePoint[] = [["w0", 50], ["w1", 75]];

describe("index chart periods", () => {
  it("starts N trading days back and ends today", () => {
    const p = rangePoints("1m", daily, weekly);
    expect(p).toHaveLength(21);
    expect(p.at(-1)).toEqual(["d299", 399]);
    expect(rangePoints("5y", daily, weekly)).toBe(weekly);
    expect(rangePoints("1y", daily.slice(0, 5), weekly)).toHaveLength(5);
  });
  it("measures the change from the first point", () => {
    expect(changeTo(weekly, 1)).toBeCloseTo(0.5);
    expect(changeTo([], 0)).toBeNull();
  });
  it("draws high values at the top and copes with a flat line", () => {
    const { y } = linePaths(weekly, 100, 50, 5);
    expect([y(75), y(50)]).toEqual([5, 45]);
    expect(linePaths([["a", 1], ["b", 1]], 10, 10, 1).line).not.toContain("NaN");
  });
});
