import { describe, expect, it } from "vitest";

import {
  delays,
  expectedDay,
  isTradingDay,
  type SiteStatus,
} from "@/lib/status/delay";

// Taiwan time -> Date
const tw = (s: string) => new Date(`${s}:00+08:00`);
const H = ["2026-10-26"]; // Monday holiday

const status = (
  over: Partial<SiteStatus["dates"]>,
  news = "2026-10-20T07:30",
): SiteStatus => ({
  generated_at: "",
  dates: {
    quotes: "2026-10-19",
    margin: "2026-10-19",
    foreign: "2026-10-19",
    ...over,
  },
  news_updated_at: news,
  holidays: H,
});

describe("trading days", () => {
  it("skips weekends and holidays", () => {
    expect(isTradingDay("2026-10-24", H)).toBe(false);
    expect(isTradingDay("2026-10-26", H)).toBe(false);
    expect(isTradingDay("2026-10-27", H)).toBe(true);
  });
  it("expects today only after the deadline", () => {
    expect(expectedDay(tw("2026-10-20T19:59"), [0, "20:00"], H)).toBe(
      "2026-10-19",
    );
    expect(expectedDay(tw("2026-10-20T20:00"), [0, "20:00"], H)).toBe(
      "2026-10-20",
    );
  });
  it("looks back over a weekend and a holiday", () => {
    expect(expectedDay(tw("2026-10-26T21:00"), [0, "20:00"], H)).toBe(
      "2026-10-23",
    );
  });
  it("gives margin until 09:00 the next morning", () => {
    expect(expectedDay(tw("2026-10-21T08:59"), [1, "09:00"], H)).toBe(
      "2026-10-19",
    );
    expect(expectedDay(tw("2026-10-21T09:00"), [1, "09:00"], H)).toBe(
      "2026-10-20",
    );
    // Friday's margin is due Saturday 09:00
    expect(expectedDay(tw("2026-10-24T10:00"), [1, "09:00"], H)).toBe(
      "2026-10-23",
    );
  });
});

describe("delays", () => {
  it("reports nothing when everything is current", () => {
    expect(delays(tw("2026-10-20T12:00"), status({}))).toEqual([]);
  });
  it("flags the close after 20:00 and keeps the shown date", () => {
    expect(delays(tw("2026-10-20T20:30"), status({}))).toEqual([
      { key: "quotes", shown: "2026-10-19" },
      { key: "foreign", shown: "2026-10-19" },
    ]);
  });
  it("does not flag on a holiday", () => {
    const s = status(
      { quotes: "2026-10-23", foreign: "2026-10-23", margin: "2026-10-23" },
      "2026-10-26T07:30",
    );
    expect(delays(tw("2026-10-26T22:00"), s)).toEqual([]);
  });
  it("flags news after 09:00 when the 07:30 run did not happen", () => {
    const current = {
      quotes: "2026-10-20",
      foreign: "2026-10-20",
      margin: "2026-10-19",
    };
    expect(
      delays(tw("2026-10-21T08:30"), status(current, "2026-10-20T07:30")),
    ).toEqual([]);
    expect(
      delays(
        tw("2026-10-21T09:30"),
        status({ ...current, margin: "2026-10-20" }, "2026-10-20T07:30"),
      ),
    ).toEqual([{ key: "news", shown: "2026-10-20T07:30" }]);
  });
  it("ignores a source with no date", () => {
    expect(
      delays(
        tw("2026-10-20T21:00"),
        status({ quotes: null, foreign: null }),
      ).map((d) => d.key),
    ).toEqual([]);
  });
});
