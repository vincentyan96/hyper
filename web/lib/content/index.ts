// Build-time access to content/indicators.yaml, the single file for indicator notes and
// readability copy (readability spec article 0).
import { readFileSync } from "node:fs";
import path from "node:path";

import { parse } from "yaml";

import type { Content, Indicator } from "./types";

const FILE = path.join(process.cwd(), "..", "content", "indicators.yaml");

let cached: Content | null = null;

export function getContent(): Content {
  cached ??= parse(readFileSync(FILE, "utf-8")) as Content;
  return cached;
}

export function indicator(key: string): Indicator {
  const ind = getContent().indicators[key];
  if (!ind) throw new Error(`content/indicators.yaml has no indicator "${key}"`);
  return ind;
}

/** A summary-line template from the content file, filled with values. */
export function summary(key: string, values: Record<string, string | number> = {}): string {
  const template = getContent().summaries[key];
  if (template === undefined) throw new Error(`content/indicators.yaml has no summary "${key}"`);
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`));
}

export { glossaryEntries } from "./check";
export type { Content, GlossaryEntry, Indicator } from "./types";
