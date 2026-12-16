import { describe, expect, it } from "vitest";

import { defaultSets, parseSets, readPick, type PickData } from "@/lib/metrics/industryPicks";
import type { GroupStock } from "@/lib/types";

const tr = (k: string, v?: Record<string, string | number>) => (v ? `${k}${JSON.stringify(v)}` : k);
const stock = { name: "南電", market: "twse", pe: 38.7, eps: 12.49, gross_margin: 0.2167, period: "2026Q3",
  operating_margin: 0.1824, roe: 0.1527, peg: null, groups: ["abf"], covered: true } as GroupStock;
const data: PickData = {
  tiles: [{ key: "半導體業", name: "半導體業", change: -0.012, valuation_median: 0.61, valuation_zone: "mid", revenue_yoy_median: 0.2 }],
  leaders: { top: { name: "台積電", points: 120.5, return: 0.02 }, bottom: null },
  flows: { foreign: -12.3e8, trust: null, dealer: 5e8 },
  stocks: { "8046": stock },
};

describe("readPick", () => {
  it("reads a stock metric from groups.json", () => {
    expect(readPick("s:8046:operating_margin", data, tr)).toEqual({ label: "南電 pm_operating_margin", value: "18.2%", sub: "2026Q3" });
    expect(readPick("s:8046:peg", data, tr)?.value).toBe("picks_na");
    expect(readPick("s:8046:pe", data, tr)).toMatchObject({ value: "38.7", unit: "倍" });
  });
  it("shows a placeholder until groups.json is loaded", () => {
    expect(readPick("s:8046:roe", { ...data, stocks: null }, tr)?.value).toBe("…");
  });
  it("reads industry tiles, leaders and flows", () => {
    expect(readPick("t:半導體業:change", data, tr)).toMatchObject({ value: "-1.2%", sign: -0.012 });
    expect(readPick("t:半導體業:valuation", data, tr)).toMatchObject({ value: "61.0%", sub: "percentile_mid" });
    expect(readPick("a:top", data, tr)).toMatchObject({ value: "+120.5", sign: 120.5 });
    expect(readPick("a:bottom", data, tr)?.value).toBe("picks_na");
    expect(readPick("f:foreign", data, tr)).toMatchObject({ value: "-12.3", sign: -12.3e8 });
    expect(readPick("f:trust", data, tr)?.value).toBe("picks_na");
  });
  it("drops unknown ids and tiles", () => {
    expect(readPick("t:不存在:change", data, tr)).toBeNull();
    expect(readPick("s:8046:nope", data, tr)).toBeNull();
    expect(readPick("x:1", data, tr)).toBeNull();
  });
});

describe("sets", () => {
  it("keeps only three-string sets", () => {
    expect(parseSets([["a", "b", "c"], ["a"], "x", [1, 2, 3]])).toEqual([["a", "b", "c"]]);
    expect(parseSets("x")).toBeNull();
  });
  it("defaults to the semiconductor day change, top leader and foreign", () => {
    expect(defaultSets(data.tiles)).toEqual([["t:半導體業:change", "a:top", "f:foreign"]]);
  });
});
