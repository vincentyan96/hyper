import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { MAX_ITEMS, isTile, layout, parseItem, parseItems, toggleItem } from "@/lib/custom/items";
import { stockModules } from "@/lib/custom/stockFigures";
import type { Stock } from "@/lib/types";

const tile = (n: number) => `market/flows/foreign:${n}`;

describe("custom items", () => {
  it("reads whole modules and single figures", () => {
    expect(parseItem("market/flows")).toEqual({ scope: "market", module: "flows" });
    expect(parseItem("market/flows/foreign")).toEqual({ scope: "market", module: "flows", figure: "foreign" });
    expect(parseItem("stock/1303/health/overall")).toEqual({ scope: "stock", code: "1303", module: "health", figure: "overall" });
    expect(parseItem("market/industry_track/val:a/b")).toMatchObject({ figure: "val:a/b" });
    for (const bad of ["", "home", "other/x", "stock/1303", "market/flows/", "home/news/x"]) expect(parseItem(bad), bad).toBeNull();
  });
  it("drops saved items it cannot read, repeats and anything past the limit", () => {
    expect(parseItems(null)).toEqual([]);
    expect(parseItems("{")).toEqual([]);
    expect(parseItems('["home/news","home/news",3,"x"]')).toEqual(["home/news"]);
    expect(parseItems(JSON.stringify(Array.from({ length: 14 }, (_, i) => tile(i))))).toHaveLength(MAX_ITEMS);
  });
  it("refuses an eleventh item and still removes", () => {
    const ten = Array.from({ length: MAX_ITEMS }, (_, i) => tile(i));
    expect(toggleItem(ten, "home/news")).toEqual({ items: ten, full: true });
    expect(toggleItem(ten, tile(0)).items).toHaveLength(MAX_ITEMS - 1);
  });
});

describe("layout", () => {
  it("fills every row for any mix of one to ten items", () => {
    // every combination of tiles and whole modules
    for (let n = 1; n <= MAX_ITEMS; n++)
      for (let mask = 0; mask < 2 ** n; mask++) {
        const ids = Array.from({ length: n }, (_, i) => (mask & (1 << i) ? tile(i) : `market/m${i}`));
        let column = 0;
        for (const { id, span } of layout(ids)) {
          if (span === 2) expect(column).toBe(0);
          if (!isTile(id)) expect(span).toBe(2);
          column = (column + span) % 2;
        }
        expect(column).toBe(0);
      }
  });
  it("keeps the reader's order", () => {
    expect(layout([tile(1), "home/news", tile(2), tile(3)])).toEqual([
      { id: tile(1), span: 2 }, { id: "home/news", span: 2 }, { id: tile(2), span: 1 }, { id: tile(3), span: 1 },
    ]);
  });
});

describe("stockModules", () => {
  const load = (code: string) => JSON.parse(readFileSync(path.resolve(__dirname, `../public/data/${code}.json`), "utf8")) as Stock;
  const copy = JSON.parse(readFileSync(path.resolve(__dirname, "../public/data/copy.json"), "utf8")) as { ui: Record<string, unknown> };
  const missing = new Set<string>();
  const tr = (k: string) => {
    if (typeof copy.ui[k] !== "string" && !k.startsWith("mood_word_")) missing.add(k);
    return k;
  };
  it("has copy for every label, unique ids, and no unreadable value", () => {
    // a chip maker, a bank and a company the health check may not cover fully
    for (const code of ["2303", "1303", "2881"]) {
      const mods = stockModules(load(code), tr);
      expect(new Set(mods.map((m) => m.id)).size).toBe(mods.length);
      for (const m of mods) {
        expect(new Set(m.figures.map((f) => f.id)).size, m.id).toBe(m.figures.length);
        for (const f of m.figures) expect(`${f.value}${f.sub ?? ""}`).not.toMatch(/NaN|undefined|null/);
      }
    }
    expect([...missing]).toEqual([]);
  });
  it("gives 財報健康 as one figure", () => {
    const health = stockModules(load("1303"), tr).find((m) => m.id === "health");
    expect(health?.figures[0].id).toBe("overall");
  });
});
