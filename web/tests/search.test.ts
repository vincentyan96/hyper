import { describe, expect, it } from "vitest";

import { search, type SearchDoc } from "@/lib/search";

const doc: SearchDoc = {
  stocks: [
    ["1101", "台泥", null],
    ["2330", "台積電", "/logos/2330.png"],
    ["3301", "某某", null],
    ["2303", "聯電", null],
  ],
  groups: [["ind_24", "半導體", 90]],
};
const codes = (q: string) => search(doc, q).stocks.map((s) => s[0]);

describe("search", () => {
  it("finds by code and by name, closest first", () => {
    expect(codes("2330")).toEqual(["2330"]);
    expect(codes("330")).toEqual(["3301", "2330"]);
    expect(codes("台")).toEqual(["1101", "2330"]);
    expect(codes(" 臺積 ")).toEqual(["2330"]);
  });
  it("finds industries, and nothing for an empty or unknown query", () => {
    expect(search(doc, "半導").groups).toHaveLength(1);
    expect(search(doc, "  ")).toEqual({ stocks: [], groups: [] });
    expect(codes("zzz")).toEqual([]);
  });
  it("keeps the list short", () => {
    const many: SearchDoc = { stocks: Array.from({ length: 50 }, (_, i) => [`${1000 + i}`, "甲", null]), groups: [] };
    expect(search(many, "甲").stocks).toHaveLength(8);
  });
});
