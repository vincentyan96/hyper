import { describe, expect, it } from "vitest";

import { peerRows, stockGroups } from "@/lib/industry/groups";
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
