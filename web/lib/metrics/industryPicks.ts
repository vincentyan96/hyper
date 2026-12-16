// 看分析 custom card sets (Vincent 2026-12-15, M4/M9): each set is three picks, read from the
// 產業地圖 data (one stock's metric, groups.json) or the 產業追蹤 data (an industry tile's day change,
// valuation position or revenue growth; the day's index point leaders; investor net buys).
// Pick ids are strings so a set can be stored as JSON:
//   s:<code>:<metric>          a stock metric from groups.json
//   t:<tile key>:<metric>      an industry tile metric
//   a:top | a:bottom           the stock adding / removing the most index points today
//   f:foreign | f:trust | f:dealer   the latest day's net buy
// Pure functions; the caller passes the copy lookup in.
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import type { GroupStock } from "@/lib/types";

export const STOCK_METRICS = [
  "operating_margin",
  "roe",
  "peg",
  "gross_margin",
  "revenue_yoy",
  "profit_yoy",
  "eps_ttm_yoy",
  "fcf_margin",
  "pe",
  "forward_pe",
  "eps",
] as const;
export type StockMetric = (typeof STOCK_METRICS)[number];

export const TILE_METRICS = ["change", "valuation", "revenue"] as const;
export type TileMetric = (typeof TILE_METRICS)[number];

export const FLOWS = ["foreign", "trust", "dealer"] as const;
export type Flow = (typeof FLOWS)[number];

export interface PickTile {
  key: string;
  name: string;
  change: number | null;
  valuation_median: number | null;
  valuation_zone: "low" | "mid" | "high" | null;
  revenue_yoy_median: number | null;
}

export interface PickLeader {
  name: string;
  points: number;
  return: number;
}

export interface PickData {
  tiles: PickTile[];
  leaders: { top: PickLeader | null; bottom: PickLeader | null };
  /** latest day's net buy in NTD */
  flows: Record<Flow, number | null>;
  /** groups.json stocks; null until loaded */
  stocks: Record<string, GroupStock> | null;
}

export interface PickCard {
  label: string;
  value: string;
  unit?: string;
  /** sign for the red-up / green-down colour; omitted for levels */
  sign?: number;
  sub?: string;
}

export type Tr = (key: string, values?: Record<string, string | number>) => string;

const signedPct = (v: number) => `${v > 0 ? "+" : ""}${formatPercent(v)}`;

function stockValue(m: StockMetric, v: number): Pick<PickCard, "value" | "unit" | "sign"> {
  switch (m) {
    case "operating_margin":
    case "roe":
    case "gross_margin":
    case "fcf_margin":
      return { value: formatPercent(v) };
    case "revenue_yoy":
    case "profit_yoy":
    case "eps_ttm_yoy":
      return { value: signedPct(v), sign: v };
    case "pe":
    case "forward_pe":
      return { value: formatOneDecimal(v), unit: "倍" };
    case "peg":
      return { value: formatNumber(v) };
    case "eps":
      return { value: formatNumber(v), unit: "元" };
  }
}

/** The card for one pick; `value` is the copy's 資料暫缺 when today's data has no value. */
export function readPick(id: string, d: PickData, tr: Tr): PickCard | null {
  const na = tr("picks_na");
  const [kind, a, b] = id.split(":");
  if (kind === "s") {
    const m = b as StockMetric;
    if (!STOCK_METRICS.includes(m)) return null;
    const s = d.stocks?.[a];
    const label = `${s?.name ?? a} ${tr(`pm_${m}`)}`;
    if (!d.stocks) return { label, value: "…" };
    const v = s?.[m];
    return v === null || v === undefined ? { label, value: na } : { label, ...stockValue(m, v), sub: s?.period ?? undefined };
  }
  if (kind === "t") {
    const m = b as TileMetric;
    if (!TILE_METRICS.includes(m)) return null;
    const tile = d.tiles.find((x) => x.key === a);
    if (!tile) return null;
    const label = `${tile.name} ${tr(`pt_${m}`)}`;
    if (m === "change")
      return tile.change === null ? { label, value: na } : { label, value: signedPct(tile.change), sign: tile.change };
    if (m === "revenue")
      return tile.revenue_yoy_median === null
        ? { label, value: na }
        : { label, value: signedPct(tile.revenue_yoy_median), sign: tile.revenue_yoy_median, sub: tr("pt_median") };
    return tile.valuation_median === null
      ? { label, value: na }
      : {
          label,
          value: formatPercent(tile.valuation_median),
          ...(tile.valuation_zone && { sub: tr(`percentile_${tile.valuation_zone}`) }),
        };
  }
  if (kind === "a" && (a === "top" || a === "bottom")) {
    const s = d.leaders[a];
    const label = tr(`pt_attr_${a}`);
    return s
      ? { label, value: `${s.points > 0 ? "+" : ""}${formatOneDecimal(s.points)}`, unit: tr("card_points_unit"), sign: s.points, sub: `${s.name} ${signedPct(s.return)}` }
      : { label, value: na };
  }
  if (kind === "f" && (FLOWS as readonly string[]).includes(a)) {
    const v = d.flows[a as Flow];
    const label = tr(`pt_${a}`);
    return v === null
      ? { label, value: na }
      : { label, value: `${v > 0 ? "+" : v < 0 ? "-" : ""}${formatOneDecimal(Math.abs(v) / 1e8)}`, unit: tr("margin_unit"), sign: v };
  }
  return null;
}

/** Stored sets: an array of three-id arrays; anything malformed is dropped. */
export function parseSets(raw: unknown): string[][] | null {
  if (!Array.isArray(raw)) return null;
  return raw.filter(
    (s): s is string[] => Array.isArray(s) && s.length === 3 && s.every((x) => typeof x === "string"),
  );
}

/** The set shown before the reader picks anything: the largest industry's day change, today's top
 * index point contributor and the foreign net buy. */
export function defaultSets(tiles: PickTile[]): string[][] {
  const first = tiles.find((t) => t.key === "半導體業") ?? tiles[0];
  return [[first ? `t:${first.key}:change` : "a:bottom", "a:top", "f:foreign"]];
}
