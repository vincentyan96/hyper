import type { DcaSeries } from "@/lib/dca/backtest";
import type { SiteStatus } from "@/lib/status/delay";
// Build-time data access: reads the JSON produced by pipeline/build.py.
import { readFileSync } from "node:fs";
import path from "node:path";

import { parse } from "yaml";

import type { AllocationConfig } from "./allocation/allocation";
import type { FeeRules } from "./portfolio/fees";

import type { Copy, DailyBrief, EtfDoc, EtfEntry, GroupsDoc, IndexEntry, MarketDoc, Stock } from "./types";

const DATA_DIR = path.join(process.cwd(), "public", "data");

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(path.join(DATA_DIR, file), "utf-8")) as T;
}

export function getIndex(): IndexEntry[] {
  return readJson<{ stocks: IndexEntry[] }>("index.json").stocks;
}

export function getStock(code: string): Stock {
  return readJson<Stock>(`${code}.json`);
}

export function hasStock(code: string): boolean {
  return getIndex().some((s) => s.code === code);
}

let groups: GroupsDoc | undefined;

export function getGroups(): GroupsDoc {
  groups ??= readJson<GroupsDoc>("groups.json");
  return groups;
}

export function getEtfs(): EtfEntry[] {
  return readJson<{ etfs: EtfEntry[] }>("etfs.json").etfs;
}

export function getEtf(code: string): EtfDoc {
  return readJson<EtfDoc>(`etf/${code}.json`);
}

export function getMarket(): MarketDoc {
  return readJson<MarketDoc>("market.json");
}

/** Daily index candles (kline/TAIEX.json or kline/TPEx.json), oldest first; null when not built. */
export function getIndexCandles(
  code: "TAIEX" | "TPEx",
): { date: string; open: number; high: number; low: number; close: number }[] | null {
  try {
    const f = readJson<{ date: string[]; open: number[]; high: number[]; low: number[]; close: number[] }>(
      `kline/${code}.json`,
    );
    return f.date.map((date, i) => ({ date, open: f.open[i], high: f.high[i], low: f.low[i], close: f.close[i] }));
  } catch {
    return null;
  }
}

export interface NewsHeadline {
  title: string;
  source: string;
  link: string;
  published: string;
  /** how many outlets in the feed carry the same story */
  outlets: number;
}

export interface HomeNews {
  updated_at: string | null;
  /** headlines per category (pipeline config/news.yaml), most widely reported first; published is
   * Taipei time YYYY-MM-DDTHH:MM */
  categories: Partial<Record<NewsCategory, NewsHeadline[]>>;
}

export const NEWS_CATEGORIES = ["markets", "macro", "etf", "fx"] as const;
export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

export type HomeHoldingsInfo = Record<string, { news_30d: number; ex: { date: string; cash: number | null } | null }>;

export function getHomeNews(): HomeNews {
  return readJson<HomeNews>("home_news.json");
}

export function getStatus(): SiteStatus {
  return readJson<SiteStatus>("status.json");
}

export function getDailyBrief(): DailyBrief {
  return readJson<DailyBrief>("daily_brief.json");
}

export function getHomeHoldings(): HomeHoldingsInfo {
  return readJson<HomeHoldingsInfo>("home_holdings.json");
}

export function getDcaSeries(code: string): DcaSeries | undefined {
  try {
    return readJson<DcaSeries>(`dca/${code}.json`);
  } catch {
    return undefined;
  }
}

export function getCopy(): Copy {
  return readJson<Copy>("copy.json");
}

/** A plain UI string from copy_zh_tw.yaml (ui section). */
export function t(copy: Copy, key: string, values?: Record<string, string | number>): string {
  const value = copy.ui[key];
  if (typeof value !== "string") throw new Error(`copy.ui.${key} is not a string`);
  return values ? fill(value, values) : value;
}

/** All plain-string UI copy, for passing to client components. */
export function uiStrings(copy: Copy): Record<string, string> {
  return Object.fromEntries(Object.entries(copy.ui).filter((e): e is [string, string] => typeof e[1] === "string"));
}

/** The strings whose key starts with one of the prefixes: what a client component on thousands of pages
 * needs, instead of all of them (about 50 KB a copy). */
export function uiText(copy: Copy, ...prefixes: string[]): Record<string, string> {
  return Object.fromEntries(Object.entries(uiStrings(copy)).filter(([k]) => prefixes.some((p) => k.startsWith(p))));
}

/** Fill "{name}" placeholders in a copy template. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
}

/** Trading costs from config/fees.yaml (commission rate, default discount, minimum fee, sell tax). */
export function getFeeRules(): FeeRules {
  const file = path.join(process.cwd(), "..", "config", "fees.yaml");
  return parse(readFileSync(file, "utf-8")) as FeeRules;
}

/** Reference allocation rows from pipeline/config/thresholds.yaml (reference_allocation). */
export function getAllocationConfig(): AllocationConfig {
  const file = path.join(process.cwd(), "..", "pipeline", "config", "thresholds.yaml");
  const doc = parse(readFileSync(file, "utf-8")) as { reference_allocation?: Partial<AllocationConfig> };
  return {
    window_days: doc.reference_allocation?.window_days ?? 250,
    rows: doc.reference_allocation?.rows ?? [],
  };
}
