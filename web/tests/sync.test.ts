import { describe, expect, it } from "vitest";

import { changes, isSynced, merge, readCloud } from "@/lib/sync/merge";

const H = "portfolio-v2";
const W = "watchlist-v1";
const holdings = (...rows: [string, number][]) => JSON.stringify(rows.map(([code, shares]) => ({ code, shares })));
const codes = (raw: string) => (JSON.parse(raw) as { code: string; shares: number }[]).map((h) => [h.code, h.shares]);

describe("what is synced", () => {
  it("takes the reader's data and choices, not the device's", () => {
    for (const k of [H, W, "holdings-discount-v1", "hyper:custom", "hyper:picks:flows", "hyper:module-order:home"]) expect(isSynced(k), k).toBe(true);
    for (const k of ["hyper:theme", "hyper:flags", "auth-email", "auth-seen", "install-seen", "cloud-sync-v1"]) expect(isSynced(k), k).toBe(false);
  });
  it("ignores anything unexpected in the cloud document", () => {
    expect(readCloud(null)).toEqual({});
    expect(readCloud({ [W]: "[]", "hyper:custom": 3, "auth-seen": "1", other: "x" })).toEqual({ [W]: "[]" });
  });
});

describe("merge", () => {
  it("puts a new account's device data in the cloud, and the cloud on an empty device", () => {
    const data = { [H]: holdings(["2330", 1000]), "hyper:custom": "[]" };
    expect(merge(data, null, {})).toEqual(data);
    expect(merge({}, null, data)).toEqual(data);
  });
  it("loses nothing at the first sign-in on a device with its own data", () => {
    const next = merge(
      { [H]: holdings(["2330", 5], ["2303", 200]), [W]: '["1303","2330"]', "hyper:week-bars": "trust" },
      null,
      { [H]: holdings(["2330", 1000]), [W]: '["2330"]', "hyper:week-bars": "foreign" },
    );
    // the same stock is not added up: it is most likely the same holding typed twice
    expect(codes(next[H])).toEqual([["2330", 1000], ["2303", 200]]);
    expect(JSON.parse(next[W])).toEqual(["2330", "1303"]);
    expect(next["hyper:week-bars"]).toBe("foreign");
  });
  it("follows the cloud where this device changed nothing, including removals", () => {
    const base = { [H]: "a", [W]: "b" };
    expect(merge({ ...base }, base, { [H]: "new" })).toEqual({ [H]: "new" });
  });
  it("keeps a change made here since the last sync, including a removal", () => {
    const base = { [H]: "a", [W]: "b", "hyper:custom": "c" };
    expect(merge({ [H]: "mine", [W]: "b" }, base, { [H]: "a", [W]: "theirs", "hyper:custom": "c" })).toEqual({ [H]: "mine", [W]: "theirs" });
  });
});

it("changes lists new values and removals only", () => {
  expect(changes({ a: "1", b: "2", c: "3" }, { a: "1", b: "x", d: "4" })).toEqual({ b: "x", c: null, d: "4" });
});
