import { describe, expect, it, vi } from "vitest";

import {
  checkRequest,
  cleanItems,
  makeLimiter,
} from "../../server/api/_lib/recognize-core";
import {
  addCode,
  averageCost,
  collapse,
  matchCode,
  mergeHoldings,
  removeCode,
  setShares,
  setTotal,
  toRows,
  upsertHolding,
  toShares,
} from "@/lib/portfolio/holdings";
import { OLD_MANUAL_KEY, STORAGE_KEY, loadHoldings } from "@/lib/portfolio/store";

const KNOWN = [
  { code: "2330", name: "台積電" },
  { code: "2317", name: "鴻海" },
  { code: "0050", name: "元大台灣50" },
  { code: "00878", name: "國泰永續高股息" },
  { code: "2881", name: "富邦金" },
  { code: "2882", name: "國泰金" },
];

describe("toShares", () => {
  it("converts lots to shares", () => {
    expect(toShares(3, "張")).toBe(3000);
    expect(toShares(150, "股")).toBe(150);
    expect(toShares(1.5, "張")).toBe(1500);
  });
});

describe("matchCode", () => {
  it("uses the code on the screenshot", () => {
    expect(matchCode({ code: "2330", name: "" }, KNOWN)).toBe("2330");
  });
  it("matches an exact name", () => {
    expect(matchCode({ code: "", name: "鴻海" }, KNOWN)).toBe("2317");
  });
  it("matches a shortened name when only one fits", () => {
    expect(matchCode({ code: "", name: "國泰永續高" }, KNOWN)).toBe("00878");
  });
  it("gives up on an ambiguous or unknown name", () => {
    expect(matchCode({ code: "", name: "國泰" }, KNOWN)).toBeNull();
    expect(matchCode({ code: "", name: "某公司" }, KNOWN)).toBeNull();
  });
});

describe("toRows", () => {
  it("marks covered codes and keeps unknown ones", () => {
    const rows = toRows(
      [
        { code: "", name: "台積電", quantity: 2, unit: "張", avg_cost: 812.5 },
        { code: "9999", name: "未知", quantity: 100, unit: "股" },
        { code: "", name: "某公司", quantity: 5, unit: "股", avg_cost: 0 },
      ],
      KNOWN,
    );
    expect(rows).toEqual([
      { code: "2330", name: "台積電", shares: 2000, total: 1_625_000, estimated: true, covered: true },
      { code: "9999", name: "未知", shares: 100, total: null, estimated: false, covered: false },
      { code: null, name: "某公司", shares: 5, total: null, estimated: false, covered: false },
    ]);
  });
});

describe("mergeHoldings", () => {
  it("updates listed codes and appends new ones", () => {
    expect(
      mergeHoldings(
        [
          { code: "2330", shares: 1000 },
          { code: "2317", shares: 500 },
        ],
        [
          { code: "2330", shares: 3000 },
          { code: "0050", shares: 200 },
        ],
      ),
    ).toEqual([
      { code: "2330", shares: 3000 },
      { code: "2317", shares: 500 },
      { code: "0050", shares: 200 },
    ]);
  });
});

describe("collapse", () => {
  it("sums older per-purchase records and drops bad ones", () => {
    expect(
      collapse([
        { id: "a", code: "2330", shares: 1000, price: 900, fee: 20 },
        { id: "b", code: "2330", shares: 500, price: null, fee: null },
        { code: "2317", shares: 0 },
        { code: 1, shares: 5 },
      ]),
    ).toEqual([{ code: "2330", shares: 1500 }]);
    expect(collapse("x")).toEqual([]);
  });
});

describe("recognize function checks", () => {
  it("accepts a small base64 image", () => {
    expect(checkRequest({ image: "QUJD", media_type: "image/jpeg" })).toEqual({
      image: "QUJD",
      mediaType: "image/jpeg",
    });
  });
  it("rejects bad input", () => {
    expect(checkRequest(null)).toBe("bad_request");
    expect(checkRequest({ image: "QUJD", media_type: "image/gif" })).toBe(
      "bad_type",
    );
    expect(checkRequest({ image: "", media_type: "image/png" })).toBe(
      "bad_size",
    );
    expect(checkRequest({ image: "a b", media_type: "image/png" })).toBe(
      "bad_request",
    );
  });
  it("keeps only well-formed rows", () => {
    expect(
      cleanItems({
        holdings: [
          { code: " 2330 ", name: "台積電", quantity: 2, unit: "張" },
          { code: "abc", name: "x", quantity: 1, unit: "股" },
          { code: "", name: "鴻海", quantity: 0, unit: "股" },
          { code: "", name: "", quantity: 5, unit: "股" },
          {
            code: "00878",
            name: "國泰永續高股息",
            quantity: 300,
            unit: "other",
          },
        ],
      }),
    ).toEqual([
      { code: "2330", name: "台積電", quantity: 2, unit: "張" },
      { code: "00878", name: "國泰永續高股息", quantity: 300, unit: "股" },
    ]);
    expect(cleanItems({})).toEqual([]);
  });
  it("limits requests per key per hour", () => {
    const allow = makeLimiter(2);
    expect([
      allow("a", 0),
      allow("a", 1),
      allow("a", 2),
      allow("b", 3),
    ]).toEqual([true, true, false, true]);
    expect(allow("a", 3_600_001)).toBe(true);
  });
});

describe("one-tap add", () => {
  it("adds a code without shares once", () => {
    const list = addCode(
      addCode([{ code: "2330", shares: 1000 }], "0050"),
      "0050",
    );
    expect(list).toEqual([
      { code: "2330", shares: 1000 },
      { code: "0050", shares: null },
    ]);
    expect(removeCode(list, "2330")).toEqual([{ code: "0050", shares: null }]);
  });
  it("keeps holdings without shares when stored and fills them on import", () => {
    expect(
      collapse([
        { code: "0050", shares: null },
        { code: "0050", shares: 200 },
      ]),
    ).toEqual([{ code: "0050", shares: 200 }]);
    expect(
      mergeHoldings(
        [{ code: "0050", shares: null }],
        [{ code: "0050", shares: 300 }],
      ),
    ).toEqual([{ code: "0050", shares: 300 }]);
  });
});

describe("setShares", () => {
  it("fills in, changes and clears a share count", () => {
    const list = [
      { code: "2330", shares: null },
      { code: "0050", shares: 100 },
    ];
    expect(setShares(list, "2330", 1500)).toEqual([
      { code: "2330", shares: 1500 },
      { code: "0050", shares: 100 },
    ]);
    expect(setShares(list, "0050", 0)).toEqual([
      { code: "2330", shares: null },
      { code: "0050", shares: null },
    ]);
  });
});

describe("amount paid", () => {
  it("keeps what is known on import and replaces it only when an amount is given", () => {
    expect(
      mergeHoldings(
        [
          { code: "2330", shares: 1000, cost: 500 },
          { code: "2317", shares: 500, total: 50_000 },
        ],
        [
          { code: "2330", shares: 2000, total: 1_200_500 },
          { code: "2317", shares: 800 },
          { code: "0050", shares: 100, total: 9_520 },
        ],
      ),
    ).toEqual([
      { code: "2330", shares: 2000, total: 1_200_500 },
      { code: "2317", shares: 800, total: 50_000 },
      { code: "0050", shares: 100, total: 9_520 },
    ]);
  });
  it("sets and clears the amount, replacing an older average", () => {
    const list = [{ code: "2330", shares: 1000, cost: 500 }];
    const paid = setTotal(list, "2330", 512_340.4);
    expect(paid).toEqual([{ code: "2330", shares: 1000, total: 512_340 }]);
    expect(setShares(paid, "2330", 2000)).toEqual([{ code: "2330", shares: 2000, total: 512_340 }]);
    expect(setTotal(paid, "2330", null)).toEqual([{ code: "2330", shares: 1000 }]);
  });
  it("works out the average to two decimals", () => {
    expect(averageCost({ code: "2330", shares: 3000, total: 1_000_000 })).toBe(333.33);
    expect(averageCost({ code: "2330", shares: null, total: 1_000_000 })).toBeNull();
    expect(averageCost({ code: "2330", shares: 1000, cost: 512.34 })).toBe(512.34);
    expect(averageCost({ code: "2330", shares: 1000 })).toBeNull();
  });
  it("merges two records of one code", () => {
    const two = (a: object, b: object) =>
      collapse([
        { code: "2330", shares: 1000, ...a },
        { code: "2330", shares: 3000, ...b },
      ])[0];
    expect(two({ cost: 500 }, { cost: 700 })).toEqual({ code: "2330", shares: 4000, cost: 650 });
    expect(two({ total: 500_700 }, { total: 2_100_000 })).toEqual({ code: "2330", shares: 4000, total: 2_600_700 });
    expect(two({ total: 500_700 }, { cost: 700 })).toEqual({ code: "2330", shares: 4000, total: 2_600_700 });
    expect(two({ total: 500_700 }, {})).toEqual({ code: "2330", shares: 4000 });
  });
  it("takes the amount from a screenshot, else works it out from the average plus the commission", () => {
    const known = [{ code: "2330", name: "台積電" }];
    const row = (x: object) =>
      toRows([{ code: "2330", name: "台積電", quantity: 1, unit: "張", ...x }], known, (a) => a + 100)[0];
    expect(row({ total_cost: 812_900, avg_cost: 812.5 })).toMatchObject({ total: 812_900, estimated: false });
    expect(row({ avg_cost: 812.5 })).toMatchObject({ total: 812_600, estimated: true });
    expect(row({})).toMatchObject({ total: null, estimated: false });
  });
  it("adds or replaces a holding, and deletes it", () => {
    const one = upsertHolding([], { code: "2330", shares: 10, total: 9000 });
    expect(one).toEqual([{ code: "2330", shares: 10, total: 9000 }]);
    expect(upsertHolding(one, { code: "2330", shares: 20 })).toEqual([{ code: "2330", shares: 20 }]);
    expect(upsertHolding(one, { code: "0050", shares: 5 })).toHaveLength(2);
    expect(removeCode(one, "2330")).toEqual([]);
  });
  it("reads costs from the recognizer only when positive", () => {
    expect(
      cleanItems({
        holdings: [
          { code: "2330", name: "台積電", quantity: 1, unit: "張", avg_cost: 812.5, total_cost: 813_000 },
          { code: "2317", name: "鴻海", quantity: 1, unit: "張", avg_cost: 0, total_cost: 0 },
        ],
      }),
    ).toEqual([
      { code: "2330", name: "台積電", quantity: 1, unit: "張", avg_cost: 812.5, total_cost: 813_000 },
      { code: "2317", name: "鴻海", quantity: 1, unit: "張" },
    ]);
  });
});

describe("the former 手動輸入 list", () => {
  it("is merged into the one list once, and kept when saving fails", () => {
    const data = new Map([
      [STORAGE_KEY, JSON.stringify([{ code: "2330", shares: 1000, cost: 500 }])],
      [OLD_MANUAL_KEY, JSON.stringify([{ code: "2330", shares: 1000, cost: 700 }, { code: "2881", shares: 3000 }])],
    ]);
    let full = true;
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new Error("quota");
        data.set(k, v);
      },
      removeItem: (k: string) => void data.delete(k),
    });
    const merged = [
      { code: "2330", shares: 2000, cost: 600 },
      { code: "2881", shares: 3000 },
    ];
    expect(loadHoldings()).toEqual(merged);
    expect(data.has(OLD_MANUAL_KEY)).toBe(true);
    full = false;
    expect(loadHoldings()).toEqual(merged);
    expect(data.has(OLD_MANUAL_KEY)).toBe(false);
    expect(loadHoldings()).toEqual(merged);
    vi.unstubAllGlobals();
  });
});
