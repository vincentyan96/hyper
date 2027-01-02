import type { GroupsDoc, GroupTile } from "@/lib/types";

export interface GroupRow {
  code: string;
  name: string;
  eps: number | null;
  pe: number | null;
  gross_margin: number | null;
  covered: boolean;
}

export function groupRows(doc: GroupsDoc, group: GroupTile): GroupRow[] {
  return group.members.map((code) => {
    const s = doc.stocks[code];
    return { code, name: s.name, eps: s.eps, pe: s.pe, gross_margin: s.gross_margin, covered: s.covered };
  });
}

/** The largest `limit` members by market value, always including `code` itself. */
export function peerRows(doc: GroupsDoc, group: GroupTile, code: string, limit: number): GroupRow[] {
  const rows = groupRows(doc, group);
  const top = rows.slice(0, limit);
  if (top.some((r) => r.code === code)) return top;
  return [...rows.slice(0, limit - 1), ...rows.filter((r) => r.code === code)];
}

/** The groups of one stock, primary first, that have at least one other member. */
export function stockGroups(doc: GroupsDoc, code: string): GroupTile[] {
  const byKey = new Map(doc.groups.map((g) => [g.key, g]));
  return (doc.stocks[code]?.groups ?? [])
    .map((k) => byKey.get(k))
    // tag groups (傳產轉型 AI, KY 股) are kept for the pipeline only and never shown
    .filter((g): g is GroupTile => g !== undefined && g.kind !== "tag" && g.count > 1);
}

export type SortKey = "eps" | "pe" | "gross_margin";

/** Rows ordered by one column; missing values always last. */
export function sortRows(rows: GroupRow[], key: SortKey, desc: boolean): GroupRow[] {
  return [...rows].sort((a, b) => {
    const x = a[key], y = b[key];
    if (x === null || y === null) return x === null ? (y === null ? 0 : 1) : -1;
    return desc ? y - x : x - y;
  });
}

// ---- industry page: five metrics and the combined top three ----

export interface MetricRow {
  code: string;
  name: string;
  operating_margin: number | null;
  revenue_yoy: number | null;
  revenue_qoq: number | null;
  profit_yoy: number | null;
  profit_qoq: number | null;
  forward_pe: number | null;
  /** TTM free cash flow ÷ TTM revenue (covered stocks only) */
  fcf_margin: number | null;
  roe: number | null;
  /** shown, not ranked: trailing P/E ÷ TTM EPS growth in percent, and that growth */
  peg?: number | null;
  eps_ttm_yoy?: number | null;
  /** quarter of the income figures, and the quarter the free cash flow ends */
  period?: string | null;
  fcf_period?: string | null;
}

export type RankMetric = "operating_margin" | "growth" | "forward_pe" | "fcf_margin" | "roe";
export const RANK_METRICS: RankMetric[] = ["operating_margin", "growth", "forward_pe", "fcf_margin", "roe"];

export interface RankedRow extends MetricRow {
  /** rank within the group per metric (1 = first); a missing value counts as last */
  ranks: Record<RankMetric, number>;
  /** metrics without a value */
  missing: number;
  /** sum of the five ranks; lower comes first */
  total: number;
  /** 1, 2 or 3 for the top three, else null */
  place: 1 | 2 | 3 | null;
  /** order in the whole group, when the list holds only part of it */
  position?: number;
}

/** Members in market-value order with the five metrics (missing fields read as null). */
export function metricRows(doc: GroupsDoc, group: GroupTile): MetricRow[] {
  return group.members.map((code) => {
    const s = doc.stocks[code];
    return {
      code,
      name: s.name,
      operating_margin: s.operating_margin ?? null,
      revenue_yoy: s.revenue_yoy ?? null,
      revenue_qoq: s.revenue_qoq ?? null,
      profit_yoy: s.profit_yoy ?? null,
      profit_qoq: s.profit_qoq ?? null,
      forward_pe: s.forward_pe ?? null,
      fcf_margin: s.fcf_margin ?? null,
      roe: s.roe ?? null,
      peg: s.peg ?? null,
      eps_ttm_yoy: s.eps_ttm_yoy ?? null,
      period: s.period ?? null,
      fcf_period: s.fcf_period ?? null,
    };
  });
}

/** Competition ranks (1, 1, 3) of values, best first; null values rank last (n). */
function ranksOf(values: (number | null)[], higherFirst: boolean): number[] {
  const n = values.length;
  return values.map((v) => {
    if (v === null) return n;
    return 1 + values.filter((w) => w !== null && (higherFirst ? w > v : w < v)).length;
  });
}

/**
 * Combined order (equal weights): each metric is ranked within the group (operating margin, growth,
 * free-cash-flow margin and ROE high first; forward P/E low first), the five ranks are added, and the lowest
 * sum comes first. Growth is the mean of the revenue-YoY and net-income-YoY ranks. A missing metric
 * counts as last; a stock missing two or more metrics is listed but cannot take a top-three place.
 * Ties keep market-value order. Returns rows in combined order, eligible stocks first.
 */
/** What a stock page carries of a ranking: the first `limit` rows and the stock's own, each with its
 * position, not the whole group (an industry can have 200 companies). The industry page has them all. */
export function nearRows(ranked: RankedRow[], self: string, limit: number): RankedRow[] {
  return ranked.map((r, i) => ({ ...r, position: i + 1 })).filter((r, i) => i < limit || r.code === self);
}

export function rankGroup(rows: MetricRow[]): RankedRow[] {
  const n = rows.length;
  const om = ranksOf(rows.map((r) => r.operating_margin), true);
  const ry = ranksOf(rows.map((r) => r.revenue_yoy), true);
  const py = ranksOf(rows.map((r) => r.profit_yoy), true);
  const pe = ranksOf(rows.map((r) => r.forward_pe), false);
  const fcf = ranksOf(rows.map((r) => r.fcf_margin), true);
  const roe = ranksOf(rows.map((r) => r.roe), true);
  const ranked = rows.map((r, i) => {
    const growthMissing = r.revenue_yoy === null && r.profit_yoy === null;
    const ranks: Record<RankMetric, number> = {
      operating_margin: om[i],
      growth: growthMissing ? n : (ry[i] + py[i]) / 2,
      forward_pe: pe[i],
      fcf_margin: fcf[i],
      roe: roe[i],
    };
    const missing =
      [r.operating_margin, r.forward_pe, r.fcf_margin, r.roe].filter((v) => v === null).length + (growthMissing ? 1 : 0);
    const total = RANK_METRICS.reduce((sum, k) => sum + ranks[k], 0);
    const row: RankedRow = { ...r, ranks, missing, total, place: null };
    return row;
  });
  // Array.prototype.sort is stable, so equal totals keep market-value order
  const eligible = ranked.filter((r) => r.missing < 2).sort((a, b) => a.total - b.total);
  const rest = ranked.filter((r) => r.missing >= 2);
  eligible.slice(0, 3).forEach((r, i) => (r.place = (i + 1) as 1 | 2 | 3));
  return [...eligible, ...rest];
}

/** The metric cells of a ranking row, keyed as in content/indicators.yaml. */
export const CELL_METRICS = [
  "operating_margin",
  "roe",
  "forward_pe",
  "peg",
  "fcf_margin",
  "eps_ttm_yoy",
  "revenue_growth",
  "profit_growth",
] as const;
export type CellMetric = (typeof CELL_METRICS)[number];
