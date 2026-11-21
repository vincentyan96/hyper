import { describe, expect, it } from "vitest";

import { peerRows, rankGroup, stockGroups, type MetricRow } from "@/lib/industry/groups";
import type { GroupsDoc, GroupStock } from "@/lib/types";

const s = (groups: string[]): GroupStock => ({
  name: "x", market: "twse", pe: 10, eps: 1, gross_margin: 0.3, period: "2026Q2", groups, covered: false,
});
const doc: GroupsDoc = {
  as_of: "2026-11-03",
  basis: [],
  stocks: { A: s(["g", "solo"]), B: s(["g"]), C: s(["g"]), D: s(["g"]) },
  groups: [
    { key: "g", name: "G", kind: "official", avg_pe: 10, pe_count: 4, count: 4, members: ["B", "C", "D", "A"] },
    { key: "solo", name: "S", kind: "tag", avg_pe: 10, pe_count: 1, count: 1, members: ["A"] },
  ],
};

describe("peerRows", () => {
  it("keeps the stock itself when it is outside the top", () => {
    expect(peerRows(doc, doc.groups[0], "A", 2).map((r) => r.code)).toEqual(["B", "A"]);
    expect(peerRows(doc, doc.groups[0], "B", 2).map((r) => r.code)).toEqual(["B", "C"]);
  });
});

describe("stockGroups", () => {
  it("lists groups primary first and drops groups without peers", () => {
    expect(stockGroups(doc, "A").map((g) => g.key)).toEqual(["g"]);
    expect(stockGroups(doc, "Z")).toEqual([]);
  });
  it("leaves out tag groups", () => {
    const tagged: GroupsDoc = {
      ...doc,
      groups: [...doc.groups, { key: "ky", name: "KY", kind: "tag", avg_pe: 10, pe_count: 2, count: 2, members: ["A", "B"] }],
      stocks: { ...doc.stocks, A: s(["g", "ky"]) },
    };
    expect(stockGroups(tagged, "A").map((g) => g.key)).toEqual(["g"]);
  });
});

describe("sortRows", () => {
  it("sorts by a column with missing values last", async () => {
    const { sortRows } = await import("@/lib/industry/groups");
    const r = (code: string, pe: number | null) => ({ code, name: code, eps: 1, pe, gross_margin: null, covered: true });
    const rows = [r("a", 10), r("b", null), r("c", 30)];
    expect(sortRows(rows, "pe", true).map((x) => x.code)).toEqual(["c", "a", "b"]);
    expect(sortRows(rows, "pe", false).map((x) => x.code)).toEqual(["a", "c", "b"]);
  });
});

const m = (code: string, v: Partial<MetricRow>): MetricRow => ({
  code, name: code, operating_margin: null, revenue_yoy: null, revenue_qoq: null, profit_yoy: null,
  profit_qoq: null, forward_pe: null, fcf_margin: null, roe: null, ...v,
});

describe("rankGroup", () => {
  const full = (om: number, yoy: number, pe: number, fcf: number, roe: number) => ({
    operating_margin: om, revenue_yoy: yoy, profit_yoy: yoy, forward_pe: pe, fcf_margin: fcf, roe,
  });
  it("adds equal-weight ranks; forward P/E low first", () => {
    const r = rankGroup([
      m("A", full(0.1, 0.1, 30, 1, 0.1)),
      m("B", full(0.3, 0.3, 10, 3, 0.3)),
      m("C", full(0.2, 0.2, 20, 2, 0.2)),
    ]);
    expect(r.map((x) => [x.code, x.total, x.place])).toEqual([["B", 5, 1], ["C", 10, 2], ["A", 15, 3]]);
    expect(r[0].ranks.forward_pe).toBe(1);
  });
  it("counts a missing metric as last and drops stocks missing two from the top three", () => {
    const r = rankGroup([
      m("A", full(0.3, 0.3, 10, 3, 0.3)),
      m("B", { ...full(0.2, 0.2, 20, 2, 0.2), fcf_margin: null }),
      m("C", { operating_margin: 0.9, roe: 0.9, revenue_yoy: 0.9 }),
      m("D", full(0.1, 0.1, 30, 1, 0.1)),
    ]);
    expect(r.find((x) => x.code === "B")!.ranks.fcf_margin).toBe(4);
    expect(r.find((x) => x.code === "C")!.place).toBeNull();
    expect(r.at(-1)!.code).toBe("C");
    expect(r.filter((x) => x.place).map((x) => x.code)).toEqual(["A", "B", "D"]);
  });
  it("averages the revenue and profit growth ranks; ties keep market-value order", () => {
    const r = rankGroup([
      m("A", { ...full(0.2, 0, 10, 1, 0.2), revenue_yoy: 0.5, profit_yoy: 0.1 }),
      m("B", { ...full(0.2, 0, 10, 1, 0.2), revenue_yoy: 0.1, profit_yoy: 0.5 }),
    ]);
    expect(r.map((x) => x.ranks.growth)).toEqual([1.5, 1.5]);
    expect(r.map((x) => x.code)).toEqual(["A", "B"]);
  });
});
