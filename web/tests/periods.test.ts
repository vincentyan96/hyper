import { describe, expect, it } from "vitest";

import { MAIN_PERIODS, periodKey, signSentence } from "@/lib/periods";
import { getCopy, t } from "@/lib/data";

const words = { up: "買超", down: "賣超", all: "{periods}都是{word}", part: "{periods}{word}", join: "、", between: "；", end: "。" };
const rows = (...v: number[]) => v.map((value, i) => ({ label: ["近 5 日", "近 1 個月", "近 3 個月"][i], value }));

describe("signSentence", () => {
  it("says it once when every period agrees", () => {
    expect(signSentence(rows(1, 2, 3), words)).toBe("近 5 日、近 1 個月、近 3 個月都是買超。");
  });
  it("starts with the side of the latest period", () => {
    expect(signSentence(rows(-1, 2, 3), words)).toBe("近 5 日賣超；近 1 個月、近 3 個月買超。");
    expect(signSentence(rows(1, -2, 3), words)).toBe("近 5 日、近 3 個月買超；近 1 個月賣超。");
  });
  it("leaves out a zero and says nothing without data", () => {
    expect(signSentence(rows(0, -2, 0), words)).toBe("近 1 個月賣超。");
    expect(signSentence([], words)).toBe("");
  });
});

describe("period names", () => {
  it("every period has a name", () => {
    for (const d of [1, 10, 30, ...MAIN_PERIODS]) expect(t(getCopy(), periodKey(d))).toMatch(/日|月/);
  });
});
