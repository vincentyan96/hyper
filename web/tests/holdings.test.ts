import { describe, expect, it } from "vitest";

import {
  checkRequest,
  cleanItems,
  makeLimiter,
} from "../../server/api/_lib/recognize-core";
import {
  addCode,
  collapse,
  matchCode,
  mergeHoldings,
  removeCode,
  removeHeld,
  setCost,
  setShares,
  setHeldCost,
  setHeldShares,
  toRows,
  upsertHolding,
  toShares,
} from "@/lib/portfolio/holdings";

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
      { code: "2330", name: "台積電", shares: 2000, cost: 812.5, covered: true },
      { code: "9999", name: "未知", shares: 100, cost: null, covered: false },
      { code: null, name: "某公司", shares: 5, cost: null, covered: false },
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

describe("average cost", () => {
  it("keeps the cost on import and replaces it only when one is given", () => {
    expect(
      mergeHoldings(
        [
          { code: "2330", shares: 1000, cost: 500 },
          { code: "2317", shares: 500, cost: 100 },
        ],
        [
          { code: "2330", shares: 2000, cost: 600 },
          { code: "2317", shares: 800 },
          { code: "0050", shares: 100, cost: 95 },
        ],
      ),
    ).toEqual([
      { code: "2330", shares: 2000, cost: 600 },
      { code: "2317", shares: 800, cost: 100 },
      { code: "0050", shares: 100, cost: 95 },
    ]);
  });
  it("sets, clears and keeps the cost when shares change", () => {
    const list = [{ code: "2330", shares: 1000 }];
    const withCost = setCost(list, "2330", 512.34);
    expect(withCost).toEqual([{ code: "2330", shares: 1000, cost: 512.34 }]);
    expect(setShares(withCost, "2330", 2000)).toEqual([{ code: "2330", shares: 2000, cost: 512.34 }]);
    expect(setCost(withCost, "2330", null)).toEqual([{ code: "2330", shares: 1000 }]);
    expect(setCost(withCost, "2330", -1)).toEqual([{ code: "2330", shares: 1000 }]);
  });
  it("averages costs of old per-purchase records by shares", () => {
    expect(
      collapse([
        { code: "2330", shares: 1000, cost: 500 },
        { code: "2330", shares: 3000, cost: 700 },
      ]),
    ).toEqual([{ code: "2330", shares: 4000, cost: 650 }]);
    expect(
      collapse([
        { code: "2330", shares: 1000, cost: 500 },
        { code: "2330", shares: 1000 },
      ]),
    ).toEqual([{ code: "2330", shares: 2000 }]);
  });
  it("adds or replaces a manual holding", () => {
    const one = upsertHolding([], { code: "2330", shares: 10, cost: 900 });
    expect(one).toEqual([{ code: "2330", shares: 10, cost: 900 }]);
    expect(upsertHolding(one, { code: "2330", shares: 20 })).toEqual([{ code: "2330", shares: 20 }]);
    expect(upsertHolding(one, { code: "0050", shares: 5 })).toHaveLength(2);
  });
  it("reads the average cost from the recognizer only when positive", () => {
    expect(
      cleanItems({
        holdings: [
          { code: "2330", name: "台積電", quantity: 1, unit: "張", avg_cost: 812.5 },
          { code: "2317", name: "鴻海", quantity: 1, unit: "張", avg_cost: 0 },
        ],
      }),
    ).toEqual([
      { code: "2330", name: "台積電", quantity: 1, unit: "張", avg_cost: 812.5 },
      { code: "2317", name: "鴻海", quantity: 1, unit: "張" },
    ]);
  });
});

describe("管理持股 across both lists", () => {
  const lists = {
    photo: [
      { code: "2330", shares: 1000, cost: 500 },
      { code: "2317", shares: null },
      { code: "0050", shares: 2000, cost: 100 },
    ],
    manual: [
      { code: "0050", shares: 2000, cost: 130 },
      { code: "2881", shares: 3000 },
    ],
  };

  it("changes a code held in one list in that list only", () => {
    const a = setHeldShares(lists, "2330", 1500);
    expect(a.photo[0]).toEqual({ code: "2330", shares: 1500, cost: 500 });
    expect(a.manual).toEqual(lists.manual);
    const b = setHeldShares(lists, "2881", 1000);
    expect(b.manual[1]).toEqual({ code: "2881", shares: 1000 });
    expect(b.photo).toEqual(lists.photo);
  });

  it("fills in a missing share count", () => {
    expect(setHeldShares(lists, "2317", 500).photo[1]).toEqual({ code: "2317", shares: 500 });
  });

  it("sets the total of a code in both lists, keeping the weighted cost", () => {
    const r = setHeldShares(lists, "0050", 3000);
    expect(r.photo.find((h) => h.code === "0050")).toEqual({ code: "0050", shares: 3000, cost: 115 });
    expect(r.manual.some((h) => h.code === "0050")).toBe(false);
    expect(collapse([...r.photo, ...r.manual]).find((h) => h.code === "0050")?.shares).toBe(3000);
  });

  it("adds a new code to the manual list", () => {
    expect(setHeldShares(lists, "2882", 1000).manual.at(-1)).toEqual({ code: "2882", shares: 1000 });
  });

  it("removes a code on zero or a non-integer count, and on delete", () => {
    for (const n of [0, -5, 1.5]) {
      const r = setHeldShares(lists, "0050", n);
      expect([...r.photo, ...r.manual].some((h) => h.code === "0050")).toBe(false);
    }
    const d = removeHeld(lists, "0050");
    expect(d.photo).toHaveLength(2);
    expect(d.manual).toHaveLength(1);
  });
});

describe("setHeldCost", () => {
  const lists = {
    photo: [{ code: "2330", shares: 1000, cost: 500 }, { code: "0050", shares: 2000 }],
    manual: [{ code: "0050", shares: 1000, cost: 150 }, { code: "2882", shares: 1000 }],
  };
  it("sets the cost in the list that holds the code", () => {
    expect(setHeldCost(lists, "2330", 612.5).photo[0]).toEqual({ code: "2330", shares: 1000, cost: 612.5 });
    expect(setHeldCost(lists, "2882", 45).manual[1]).toEqual({ code: "2882", shares: 1000, cost: 45 });
  });
  it("clears the cost with null", () => {
    expect(setHeldCost(lists, "2330", null).photo[0]).toEqual({ code: "2330", shares: 1000 });
  });
  it("merges a code held in both lists into 我的持股", () => {
    const r = setHeldCost(lists, "0050", 160);
    expect(r.photo[1]).toEqual({ code: "0050", shares: 3000, cost: 160 });
    expect(r.manual.some((h) => h.code === "0050")).toBe(false);
  });
  it("leaves the lists alone for a code not held", () => {
    expect(setHeldCost(lists, "9999", 10)).toBe(lists);
  });
});
