import { describe, expect, it } from "vitest";

import { FIRST_VISIT_SCRIPT, goesToIntro, TO_INTRO_CLASS, VISIT_KEYS } from "@/lib/firstVisit";

// runs the <head> script against a stand-in page and reports where it goes
function run(pathname: string, saved: Record<string, string> = {}, hash = "", blocked = false) {
  let to = "";
  const location = { pathname, hash, search: "", replace: (u: string) => (to = u) };
  const localStorage = {
    getItem: (k: string) => {
      if (blocked) throw new Error("blocked");
      return saved[k] ?? null;
    },
    setItem: (k: string, v: string) => void (saved[k] = v),
  };
  const marked: string[] = [];
  const document = { documentElement: { classList: { add: (c: string) => marked.push(c) } } };
  new Function("location", "localStorage", "document", FIRST_VISIT_SCRIPT)(location, localStorage, document);
  // the opening animation must know the page is only passing through
  expect(marked).toEqual(to ? [TO_INTRO_CLASS] : []);
  return to;
}

describe("first visit", () => {
  it("starts a new visitor on the introduction, once", () => {
    const saved: Record<string, string> = {};
    expect(run("/", saved)).toBe("/intro/");
    expect(run("/intro/", saved)).toBe("");
    expect(run("/", saved)).toBe("");
  });
  it("leaves returning readers and links to other pages alone", () => {
    for (const k of VISIT_KEYS) expect(run("/", { [k]: "1" })).toBe("");
    expect(run("/market/")).toBe("");
    expect(run("/", {}, "#tracking")).toBe("");
    expect(run("/", {}, "", true)).toBe("");
  });
  it("matches the rule it is written from", () => {
    expect(goesToIntro("/", "", () => false)).toBe(true);
    expect(goesToIntro("/", "", (k) => k === "auth-seen")).toBe(false);
    expect(goesToIntro("/stocks/", "", () => false)).toBe(false);
  });
});
