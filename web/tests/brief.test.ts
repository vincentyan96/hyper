import { describe, expect, it } from "vitest";

import { contributions, dividendsAhead, versusMarket } from "@/lib/portfolio/brief";

const closes = { A: [100, 110, 121], B: [50, 50, 45], C: [null, 10, 11] };
const index = [1000, 1000, 1010];

describe("versusMarket", () => {
  it("values today's shares back over the days", () => {
    const v = versusMarket([{ code: "A", shares: 10 }, { code: "B", shares: 20 }], closes, index)!;
    // 2,000 → 2,100 → 2,110
    expect(v.mine.map((x) => +x.toFixed(4))).toEqual([0, 0.05, 0.055]);
    expect(v.mineDay).toBeCloseTo(2110 / 2100 - 1);
    expect(v.marketDay).toBeCloseTo(0.01);
    expect(v.equal).toBe(false);
  });
  it("leaves out holdings without shares, or uses equal amounts when none has any", () => {
    expect(versusMarket([{ code: "A", shares: 10 }, { code: "B", shares: null }], closes, index)!.mine[2]).toBeCloseTo(0.21);
    const v = versusMarket([{ code: "A", shares: null }, { code: "B", shares: null }], closes, index)!;
    expect(v.equal).toBe(true);
    expect(v.mine[2]).toBeCloseTo((1.21 + 0.9) / 2 - 1);
  });
  it("is null when no holding has every price", () => {
    expect(versusMarket([{ code: "C", shares: 5 }, { code: "Z", shares: 5 }], closes, index)).toBeNull();
    expect(versusMarket([{ code: "A", shares: 5 }], closes, [1000])).toBeNull();
  });
});

describe("contributions", () => {
  const q = { A: { close: 110, change_pct: 0.1 }, B: { close: 90, change_pct: -0.1 }, C: { close: 101, change_pct: 0.01 }, D: { close: 10, change_pct: null } };
  it("is in NT$ when shares are known, largest gain first", () => {
    const r = contributions([{ code: "B", shares: 10 }, { code: "A", shares: 5 }, { code: "C", shares: null }, { code: "D", shares: 9 }], q);
    expect(r.unit).toBe("amount");
    expect(r.rows.map((x) => [x.code, Math.round(x.value)])).toEqual([["A", 50], ["B", -100]]);
  });
  it("folds the smallest moves and keeps the total", () => {
    const r = contributions([{ code: "A", shares: 5 }, { code: "B", shares: 10 }, { code: "C", shares: 3 }], q, 2);
    expect(r.rows.map((x) => [x.code, Math.round(x.value), x.count])).toEqual([["B", -100, 1], [null, 53, 2]]);
  });
  it("is in percent without any shares", () => {
    const r = contributions([{ code: "B", shares: null }, { code: "A", shares: null }], q);
    expect(r).toMatchObject({ unit: "pct", rows: [{ code: "A", value: 0.1 }, { code: "B", value: -0.1 }] });
  });
});

it("lists coming ex-dividend dates with the cash they bring", () => {
  const ex = { A: { date: "2027-01-20", cash: 2.5 }, B: { date: "2027-01-05", cash: null }, C: { date: "2026-12-30", cash: 1 } };
  const r = dividendsAhead([{ code: "A", shares: 1000 }, { code: "B", shares: 10 }, { code: "C", shares: 10 }], ex, "2027-01-01");
  expect(r.map((x) => [x.code, x.amount])).toEqual([["B", null], ["A", 2500]]);
});
