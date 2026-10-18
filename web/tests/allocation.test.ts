import { describe, expect, it } from "vitest";

import { MAX_SLICES, OTHER_COLOR, SLICE_COLORS, allocationSlices } from "@/lib/portfolio/allocation";

const part = (key: string, value: number) => ({ key, label: key, value });

describe("allocationSlices", () => {
  it("sorts by value and computes shares", () => {
    const out = allocationSlices([part("A", 100), part("B", 300)], "其他");
    expect(out.map((s) => s.key)).toEqual(["B", "A"]);
    expect(out.map((s) => s.share)).toEqual([0.75, 0.25]);
  });

  it("keeps colors with the entity when the value order changes", () => {
    const before = allocationSlices([part("A", 100), part("B", 300)], "其他");
    const after = allocationSlices([part("A", 500), part("B", 300)], "其他");
    const color = (list: typeof before, key: string) => list.find((s) => s.key === key)!.color;
    expect(color(before, "A")).toBe(SLICE_COLORS[0]);
    expect(color(after, "A")).toBe(SLICE_COLORS[0]);
    expect(color(after, "B")).toBe(SLICE_COLORS[1]);
  });

  it("merges parts with the same key (industry view)", () => {
    const out = allocationSlices([part("半導體業", 100), part("食品工業", 50), part("半導體業", 50)], "其他");
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ key: "半導體業", value: 150 });
  });

  it("folds the smallest into Other beyond the palette size", () => {
    const parts = Array.from({ length: 10 }, (_, i) => part(`S${i}`, 10 - i));
    const out = allocationSlices(parts, "其他");
    expect(out).toHaveLength(MAX_SLICES);
    const other = out[out.length - 1];
    expect(other).toMatchObject({ key: "__other__", label: "其他", color: OTHER_COLOR });
    expect(other.value).toBe(4 + 3 + 2 + 1);
    expect(out.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1, 10);
  });

  it("ignores zero values and returns nothing for an empty portfolio", () => {
    expect(allocationSlices([part("A", 0)], "其他")).toEqual([]);
  });
});
