import { describe, expect, it } from "vitest";

import { parsePeriods } from "@/components/HeroPeriods";
import { parseTiles } from "@/components/WeekBoard";
import { type FigureModule, FIGURE_MODULES, defaultPicks, flowWeeks, marketFigures } from "@/lib/metrics/figures";
import { parsePicks, setSlot, togglePick } from "@/lib/metrics/picks";
import type { GroupTile, MarketDoc } from "@/lib/types";

describe("picking three figures", () => {
  it("refuses a fourth until one is removed", () => {
    expect(togglePick(["a", "b", "c"], "d")).toEqual({ picks: ["a", "b", "c"], full: true });
    const less = togglePick(["a", "b", "c"], "b");
    expect(less).toEqual({ picks: ["a", "c"], full: false });
    expect(togglePick(less.picks, "d")).toEqual({ picks: ["a", "c", "d"], full: false });
  });
  it("sets one place at a time and swaps a figure already shown", () => {
    expect(setSlot(["a", "b", "c"], 0, "d")).toEqual(["d", "b", "c"]);
    expect(setSlot(["a", "b", "c"], 0, "c")).toEqual(["c", "b", "a"]);
  });
  it("ignores unusable saved choices", () => {
    expect(parsePicks(null)).toBeNull();
    expect(parsePicks("[]")).toBeNull();
    expect(parsePicks('[1,"a"]')).toBeNull();
    expect(parsePicks('["a","a","b","c","d"]')).toEqual(["a", "b", "c"]);
  });
});

describe("saved periods and week tiles", () => {
  it("falls back when the saved value does not fit", () => {
    const ids = ["3m", "6m", "ytd"];
    expect(parsePeriods(null, ids)).toEqual(["3m", "ytd"]);
    expect(parsePeriods("6m,ytd", ids)).toEqual(["6m", "ytd"]);
    expect(parsePeriods("6m,6m", ids)).toEqual(["3m", "ytd"]);
    const tiles = ["taiex", "tpex", "vix", "spx", "sox"];
    expect(parseTiles(null, tiles)).toEqual(["taiex", "spx", "sox"]);
    expect(parseTiles("tpex,spx,vix", tiles)).toEqual(["tpex", "spx", "vix"]);
    expect(parseTiles("tpex,tpex,vix", tiles)).toEqual(["taiex", "spx", "sox"]);
    expect(parseTiles(null, ["taiex", "tpex", "spx"])).toEqual(["taiex", "spx", "tpex"]);
  });
});

const flow = { as_of: "2026-12-30", net: -16.4e9, prev: 1e9, sums: [], ytd: 0, buy_days: 0, sell_days: 0, days: 0, series: [], periods: [{ days: 1, net: -16.4e9, buy_days: 0, sell_days: 1, low: 0, high: 0, percentile: 0 }, { days: 5, net: 43.4e9, buy_days: 4, sell_days: 1, low: 0, high: 0, percentile: 0 }], week: { days: [{ date: "2026-12-30", value: -16.4e9 }], total: -16.4e9 } };
const industry = (name: string, count: number) => ({ industry: name, count, valuation_median: 0.5, valuation_zone: "mid", revenue_yoy_median: -0.02, revenue_count: count, change: 0.01 });
const market = {
  index: { close: 39075.91, change_pct: 0.0078, ytd: 0.349 },
  periods: { items: [5, 10, 20, 30, 60].map((days) => ({ days, change: 0.01 })) },
  us: [{ symbol: "^GSPC", name: "標普 500", close: 7393.4, change_1d: -0.0034 }],
  vix: { close: 15.55, change_1d: 0.0078 },
  vix_position: { percentile: 0.18, since: "2025-01-02", year_ends: [{ year: 2025, date: "2025-12-31", value: 14.95 }] },
  week: { taiex: { to: 39075.91, change: 0.027 }, vix: { to: 15.55, change: 0.049 }, spx: { to: 7393.4, change: -0.005 }, sox: { to: 9634.8, change: -0.011 } },
  cycle: { month: "2026-11", score: 39, signal: "紅", history: [{ month: "2025-12", score: 38, signal: "紅" }] },
  valuation: { pe: { current: 19.02, percentile: 0.53, windows: [], year_ends: [{ year: 2025, date: "2025-12-31", value: 21.63 }] }, pb: null },
  thermometer: { median: 0.385, zones: { low: 47, mid: 85, high: 19 } },
  attribution: { up: [{ code: "2330", name: "台積電", points: 277.2, return: 0.016 }], down: [{ code: "2317", name: "鴻海", points: -15, return: -0.01 }], advancers: 521, decliners: 400, industries: [] },
  foreign: flow, trust: flow, dealer: flow, margin: null, short: null, futures: null, tpex: null, report: null,
  industry_map: { industries: [industry("半導體業", 40), industry("光電業", 3), industry("塑膠工業", 5), industry("航運業", 9)] },
} as unknown as MarketDoc;
const groups = [{ key: "foundry", name: "晶圓代工", kind: "ai", avg_pe: 22.3 }, { key: "ky", name: "KY 股", kind: "tag", avg_pe: 9 }] as unknown as GroupTile[];
const tr = (k: string, v?: Record<string, string | number>) => (v ? `${k}(${Object.values(v).join(",")})` : k);

describe("marketFigures", () => {
  const all = marketFigures(market, groups, tr);
  it("offers every default and no id twice", () => {
    const defaults = defaultPicks(market);
    for (const m of FIGURE_MODULES as readonly FigureModule[]) {
      const ids = all[m].map((f) => f.id);
      expect(new Set(ids).size, m).toBe(ids.length);
      for (const d of defaults[m]) expect(ids, `${m} ${d}`).toContain(d);
    }
  });
  it("lists each investor by period and leaves out what has no data", () => {
    expect(all.flows.map((f) => f.id)).toEqual(["foreign", "foreign:5", "trust", "trust:5", "dealer", "dealer:5"]);
    expect(all.flows[0]).toMatchObject({ value: "-164.0", sign: -16.4e9 });
  });
  it("gives an industry's valuation and revenue growth, never the day's change", () => {
    expect(new Set(all.industry_track.map((f) => f.id.split(":")[0]))).toEqual(new Set(["val", "rev"]));
  });
  it("does not colour VIX as a price", () => {
    expect(all.week.find((f) => f.id === "vix")?.sign).toBeUndefined();
    expect(all.report.find((f) => f.id === "vix")?.subSign).toBeUndefined();
  });
  it("leaves tag groups out of the industry map", () => {
    expect(all.industry_map.map((f) => f.id)).toEqual(["zone:low", "zone:mid", "zone:high", "foundry"]);
  });
  it("carries the week's daily amounts with their total", () => {
    expect(flowWeeks(market, tr)[0]).toMatchObject({ key: "foreign", total: "-164.0", days: [{ text: "-164.0" }] });
  });
});
