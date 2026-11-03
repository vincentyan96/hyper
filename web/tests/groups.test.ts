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
});
