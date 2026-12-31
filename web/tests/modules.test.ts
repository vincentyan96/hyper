import { describe, expect, it } from "vitest";

import { fullRows, mergeOrder, moveTo, parseSaved, storageKey } from "@/lib/modules/order";
import { MODULES } from "@/lib/modules/registry";

const D = ["a", "b", "c", "d"];

describe("mergeOrder", () => {
  it("uses the defaults when nothing is saved", () => {
    expect(mergeOrder(null, D)).toEqual(D);
  });
  it("keeps the saved order", () => {
    expect(mergeOrder(["d", "c", "b", "a"], D)).toEqual(["d", "c", "b", "a"]);
  });
  it("drops removed modules and duplicates", () => {
    expect(mergeOrder(["x", "b", "b", "a", "c", "d"], D)).toEqual(["b", "a", "c", "d"]);
  });
  it("places a new module after the one it follows by default", () => {
    expect(mergeOrder(["c", "a", "d"], D)).toEqual(["c", "a", "b", "d"]);
  });
  it("places a new first module first", () => {
    expect(mergeOrder(["c", "b", "d"], D)).toEqual(["a", "c", "b", "d"]);
  });
});

describe("moveTo", () => {
  it("moves up and down", () => {
    expect(moveTo(D, 2, 1)).toEqual(["a", "c", "b", "d"]);
    expect(moveTo(D, 0, 3)).toEqual(["b", "c", "d", "a"]);
  });
  it("clamps at the ends", () => {
    expect(moveTo(D, 0, -1)).toEqual(D);
    expect(moveTo(D, 3, 9)).toEqual(D);
  });
});

describe("storage", () => {
  it("uses the page key from the spec", () => {
    expect(storageKey("home")).toBe("hyper:module-order:home");
  });
  it("ignores malformed values", () => {
    expect(parseSaved("{")).toBeNull();
    expect(parseSaved('{"a":1}')).toBeNull();
    expect(parseSaved("[1,2]")).toBeNull();
    expect(parseSaved('["a"]')).toEqual(["a"]);
  });
});

describe("registry", () => {
  it("has unique ids per page", () => {
    for (const mods of Object.values(MODULES)) {
      const ids = mods.map((m) => m.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe("fullRows", () => {
  it("gives an odd run's first module the whole row", () => {
    expect([...fullRows(["a", "b", "c"], [])]).toEqual(["a"]);
    expect([...fullRows(["a", "b"], [])]).toEqual([]);
    expect([...fullRows(["a"], [])]).toEqual(["a"]);
  });
  it("counts the runs between wide modules on their own", () => {
    expect([...fullRows(["w", "a", "b"], ["w"])]).toEqual(["w"]);
    expect([...fullRows(["a", "w", "b"], ["w"])].sort()).toEqual(["a", "b", "w"]);
  });
});
