import { describe, expect, it } from "vitest";

import { movers } from "@/lib/portfolio/movers";

const quotes = {
  "2330": { close: 990, change_pct: -0.01 },
  "2317": { close: 90, change_pct: -0.1 },
  "2454": { close: 1050, change_pct: 0.05 },
  "2881": { close: 102, change_pct: 0.02 },
  "0050": { close: 90, change_pct: null },
};

describe("movers", () => {
  it("takes the largest rise in percent and the largest fall in value", () => {
    const r = movers(
      [
        { code: "2330", shares: 2000 },
        { code: "2317", shares: 100 },
        { code: "2454", shares: 10 },
        { code: "2881", shares: 5000 },
        { code: "0050", shares: 1000 },
      ],
      quotes,
    );
    expect(r.best).toMatchObject({ code: "2454", pct: 0.05 });
    expect(r.best?.amount).toBeCloseTo(500);
    expect(r.worst?.code).toBe("2330"); // -20,000 against -1,000
    expect(r.worst?.amount).toBeCloseTo(-20_000);
  });
  it("falls back to percent without share counts", () => {
    const r = movers([{ code: "2330", shares: null }, { code: "2317", shares: null }], quotes);
    expect(r).toEqual({ best: null, worst: { code: "2317", pct: -0.1, amount: null } });
  });
  it("is empty without prices", () => {
    expect(movers([{ code: "0050", shares: 1 }, { code: "9999", shares: 1 }], quotes)).toEqual({ best: null, worst: null });
  });
});
