// Checks on content/indicators.yaml (readability spec article 1): every indicator has all parts,
// "what" stays within 40 characters, and no text uses a banned advice word. Pure functions.
import { ADVICE_TERMS, findBannedTerms } from "@/lib/compliance/banned-terms";

import type { Content, GlossaryEntry, Indicator } from "./types";

export const WHAT_MAX = 40;
const PARTS = ["label", "what", "why", "calc", "source", "update"] as const;

/** Characters as a reader counts them: spaces are not counted. */
export function charCount(text: string): number {
  return [...text.replace(/\s/g, "")].length;
}

export interface Problem {
  key: string;
  problem: string;
}

export function checkIndicator(key: string, ind: Indicator): Problem[] {
  const out: Problem[] = [];
  for (const part of PARTS) if (!ind[part]?.trim()) out.push({ key, problem: `missing ${part}` });
  if (ind.what && charCount(ind.what) > WHAT_MAX)
    out.push({ key, problem: `what has ${charCount(ind.what)} characters (max ${WHAT_MAX})` });
  return out;
}

/** Every string in the content, with its path, for the banned-word check. */
export function allStrings(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => allStrings(v, `${path}[${i}]`));
  if (value && typeof value === "object")
    return Object.entries(value).flatMap(([k, v]) => allStrings(v, path ? `${path}.${k}` : k));
  return [];
}

export function checkContent(content: Content): Problem[] {
  const out = Object.entries(content.indicators).flatMap(([k, v]) => checkIndicator(k, v));
  for (const [path, text] of allStrings(content)) {
    const found = findBannedTerms(text, ADVICE_TERMS);
    if (found.length) out.push({ key: path, problem: `banned: ${found.join(", ")}` });
  }
  return out;
}

/** Glossary entries: indicators with a term (unless excluded) plus the glossary-only terms. */
export function glossaryEntries(content: Content): GlossaryEntry[] {
  const fromIndicators = Object.entries(content.indicators)
    .filter(([, v]) => v.term && v.glossary !== false)
    .map(([key, v]) => ({ key, term: v.term!, label: v.label, what: v.what, why: v.why, calc: v.calc }));
  const extra = Object.entries(content.glossary_extra).map(([key, v]) => ({ key, term: v.term, what: v.what }));
  return [...fromIndicators, ...extra];
}
