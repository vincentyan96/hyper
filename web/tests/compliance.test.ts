import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ADVICE_TERMS, AI_TERMS, findBannedTerms } from "@/lib/compliance/banned-terms";

const ROOT = path.resolve(__dirname, "..");

function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p, ext) : ext.test(f) ? [p] : [];
  });
}

describe("findBannedTerms", () => {
  it("finds advice words", () => {
    expect(findBannedTerms("本益比偏高，建議減碼")).toEqual(["減碼"]);
    expect(findBannedTerms("本益比偏高，建議減碼", AI_TERMS)).toEqual(["減碼", "建議"]);
    expect(findBannedTerms("本益比高於近 5 年 85% 的交易日")).toEqual([]);
  });
});

describe("site text (spec 9.3)", () => {
  // all user-facing copy, and Chinese strings written directly in pages and components
  const sources = [
    path.resolve(ROOT, "../pipeline/config/copy_zh_tw.yaml"),
    ...files(path.join(ROOT, "app"), /\.tsx?$/),
    ...files(path.join(ROOT, "components"), /\.tsx?$/),
  ];
  it("has no advice words anywhere a user can see", () => {
    const hits: string[] = [];
    for (const file of sources) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (line.trim().startsWith("#") || line.trim().startsWith("//")) return; // comments are not shown
          const found = findBannedTerms(line, ADVICE_TERMS);
          if (found.length) hits.push(`${path.relative(ROOT, file)}:${i + 1} ${found.join(",")}`);
        });
    }
    expect(hits).toEqual([]);
  });
});
