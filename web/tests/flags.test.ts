import { describe, expect, it } from "vitest";

import { FLAG_DEFAULTS, mergeFlags } from "@/lib/flags";

describe("mergeFlags", () => {
  it("keeps the defaults without a server answer", () => {
    expect(mergeFlags({})).toEqual(FLAG_DEFAULTS);
    expect(mergeFlags(null)).toEqual(FLAG_DEFAULTS);
    expect(mergeFlags("x")).toEqual(FLAG_DEFAULTS);
  });
  it("takes boolean values of known keys only", () => {
    const f = mergeFlags({ etf: true, dca: "no", unknown: true });
    expect(f.etf).toBe(true);
    expect(f.dca).toBe(FLAG_DEFAULTS.dca);
    expect("unknown" in f).toBe(false);
  });
});
