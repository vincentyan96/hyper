import { readFileSync } from "node:fs";
import path from "node:path";

import { parse } from "yaml";
import { describe, expect, it } from "vitest";

import { charCount, checkContent, checkIndicator, glossaryEntries } from "@/lib/content/check";
import type { Content } from "@/lib/content/types";

const content = parse(
  readFileSync(path.resolve(__dirname, "../../content/indicators.yaml"), "utf-8"),
) as Content;

const base = { label: "標籤", what: "說明", why: "原因", calc: "算法", source: "來源", update: "每天" };

describe("checkIndicator", () => {
  it("passes a complete entry", () => {
    expect(checkIndicator("x", base)).toEqual([]);
  });
  it("reports missing parts", () => {
    expect(checkIndicator("x", { ...base, why: "" })).toEqual([{ key: "x", problem: "missing why" }]);
  });
  it("limits what to 40 characters, not counting spaces", () => {
    expect(checkIndicator("x", { ...base, what: "字".repeat(40) + "   " })).toEqual([]);
    expect(checkIndicator("x", { ...base, what: "字".repeat(41) })[0].problem).toMatch(/41 characters/);
  });
  it("counts characters, not UTF-16 units", () => {
    expect(charCount("😊 好")).toBe(2);
  });
});

describe("content/indicators.yaml", () => {
  it("has every part, short what lines and no banned words", () => {
    expect(checkContent(content)).toEqual([]);
  });
  it("finds banned words anywhere in the file", () => {
    const bad = { ...content, color_guide: { ...content.color_guide, note: "現在適合買進" } };
    expect(checkContent(bad)).toEqual([{ key: "color_guide.note", problem: "banned: 買進" }]);
  });
  it("lists glossary terms once each", () => {
    const keys = glossaryEntries(content).map((e) => e.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain("pb");
    expect(keys).not.toContain("report");
  });
  it("has a mood for every health status", () => {
    expect(Object.keys(content.mood).sort()).toEqual(["green", "red", "yellow"]);
  });
});
