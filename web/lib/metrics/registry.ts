// Metric registry: every market number that can be shown as a summary card (the three cards at
// the top of 看重點). Each entry has an id, a title, a reader over market.json, a display format
// and unit, and a colour rule. Pure functions: the caller passes the copy lookup in.
//
// `indicator` points at the entry in content/indicators.yaml, the one glossary the site keeps
// (definitions for ⓘ panels, the glossary page and the metric popovers); no second list is kept.
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import { type Mood, mood } from "@/lib/status/moodRules";
import type { MarketDoc } from "@/lib/types";

/** Where the metric lives on the market page: 看重點, or one of the three 看分析 tabs. */
export type MetricGroup = "summary" | "trend" | "position" | "industry";
export const METRIC_GROUPS: readonly MetricGroup[] = ["summary", "trend", "position", "industry"];

export type MetricFormat =
  | "text" // already worded (a badge, "3 / 7 項")
  | "number" // 2 decimals with thousands separators
  | "integer"
  | "signed_pct" // fraction -> +1.2%
  | "signed_points" // index points -> +8.9
  | "yi" // NTD -> 億 with one decimal
  | "signed_yi"
  | "signed_integer";

/** `updown`: red when above zero, green below (Taiwan convention); `none`: a level, no colour. */
export type ColourRule = "updown" | "none";

export interface MetricReading {
  value: number | string;
  /** a second line, already worded */
  sub?: string;
  /** sign of the second line, for its colour; omitted for no colour */
  subSign?: number;
  mood?: Mood | null;
}

export interface MetricDef {
  id: string;
  group: MetricGroup;
  title: string;
  /** key in content/indicators.yaml: the glossary entry that explains this metric */
  indicator?: string;
  format: MetricFormat;
  unit?: string;
  colour: ColourRule;
  /** null when market.json has no value for it today */
  read: (m: MarketDoc) => MetricReading | null;
}

/** A metric with today's value, formatted for a card. */
export interface MetricCard {
  id: string;
  group: MetricGroup;
  label: string;
  value: string;
  unit?: string;
  /** sign for the red-up / green-down colour; omitted for levels */
  sign?: number;
  sub?: string;
  subSign?: number;
  mood: Mood | null;
}

const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "-" : "");

export function formatMetric(format: MetricFormat, v: number | string): string {
  if (typeof v === "string") return v;
  switch (format) {
    case "text":
      return String(v);
    case "number":
      return formatNumber(v);
    case "integer":
      return formatNumber(v, 0);
    case "signed_pct":
      return `${v > 0 ? "+" : ""}${formatPercent(v)}`;
    case "signed_points":
      return `${sign(v)}${formatOneDecimal(Math.abs(v))}`;
    case "yi":
      return formatOneDecimal(v / 1e8);
    case "signed_yi":
      return `${sign(v)}${formatOneDecimal(Math.abs(v) / 1e8)}`;
    case "signed_integer":
      return `${v > 0 ? "+" : ""}${formatNumber(v, 0)}`;
  }
}

/** Copy lookup: a key in copy_zh_tw.yaml (ui section) with optional {placeholders}. */
export type Tr = (key: string, values?: Record<string, string | number>) => string;

/** Every metric the market data can offer, fixed ones first, then one per US index and industry. */
export function marketMetrics(m: MarketDoc, tr: Tr): MetricDef[] {
  const yi = tr("margin_unit");
  const pct = (v: number) => formatMetric("signed_pct", v);
  const vsPrev = (now: number, prev: number | null | undefined, f: MetricFormat) =>
    prev === null || prev === undefined
      ? {}
      : { sub: tr("card_vs_prev", { change: formatMetric(f, now - prev) }), subSign: now - prev };
  const fo = m.futures?.investors.find((i) => i.key === "foreign");
  const attr = m.attribution;

  const fixed: MetricDef[] = [
    {
      id: "valuation",
      group: "position",
      title: tr("home_stat_valuation"),
      indicator: "market_pe",
      format: "text",
      colour: "none",
      read: (d) => {
        const pe = d.valuation?.pe;
        return pe?.status
          ? { value: pe.status.badge, sub: `${formatNumber(pe.current)} 倍`, mood: mood("market_pe", pe.percentile) }
          : null;
      },
    },
    {
      id: "foreign",
      group: "position",
      title: tr("mkt_stat_foreign"),
      indicator: "foreign_net",
      format: "signed_yi",
      unit: yi,
      colour: "updown",
      read: (d) => (d.foreign ? { value: d.foreign.net } : null),
    },
    {
      id: "alerts",
      group: "summary",
      title: tr("alert_title"),
      indicator: "alerts",
      format: "text",
      colour: "none",
      read: (d) =>
        d.alerts.length
          ? { value: tr("card_alerts_value", { on: d.alerts.filter((a) => a.on).length, total: d.alerts.length }) }
          : null,
    },
    {
      id: "attr_top",
      group: "trend",
      title: tr("card_attr_top"),
      indicator: "attribution",
      format: "signed_points",
      unit: tr("card_points_unit"),
      colour: "updown",
      read: () => {
        const s = attr?.up[0];
        return s ? { value: s.points, sub: `${s.name}（${tr("card_day", { pct: pct(s.return) })}）`, subSign: s.return } : null;
      },
    },
    {
      id: "attr_bottom",
      group: "trend",
      title: tr("card_attr_bottom"),
      indicator: "attribution",
      format: "signed_points",
      unit: tr("card_points_unit"),
      colour: "updown",
      read: () => {
        const s = attr?.down[0];
        return s ? { value: s.points, sub: `${s.name}（${tr("card_day", { pct: pct(s.return) })}）`, subSign: s.return } : null;
      },
    },
    {
      id: "index5",
      group: "trend",
      title: tr("card_index5"),
      indicator: "index_move",
      format: "signed_pct",
      colour: "updown",
      read: (d) => {
        const p5 = d.periods?.items.find((p) => p.days === 5);
        return p5 ? { value: p5.change } : null;
      },
    },
    {
      id: "tpex",
      group: "trend",
      title: tr("card_tpex"),
      format: "number",
      colour: "none",
      read: (d) =>
        d.tpex
          ? { value: d.tpex.close, sub: tr("card_day", { pct: pct(d.tpex.change_pct) }), subSign: d.tpex.change_pct }
          : null,
    },
    {
      id: "vix",
      group: "trend",
      title: tr("card_vix"),
      indicator: "us_vix",
      format: "number",
      colour: "none",
      // VIX is not a price: the day's change is shown without up / down colours
      read: (d) =>
        d.vix
          ? {
              value: d.vix.close,
              ...(d.vix.change_1d === undefined ? {} : { sub: tr("card_day", { pct: pct(d.vix.change_1d) }) }),
              mood: mood("us_vix", d.vix.close),
            }
          : null,
    },
    {
      id: "margin",
      group: "position",
      title: tr("card_margin"),
      indicator: "margin",
      format: "yi",
      unit: yi,
      colour: "none",
      read: (d) =>
        d.margin
          ? {
              value: d.margin.balance,
              ...vsPrev(d.margin.balance, d.margin.prev, "signed_yi"),
              mood: mood("margin", d.margin.percentile),
            }
          : null,
    },
    {
      id: "short",
      group: "position",
      title: tr("card_short"),
      indicator: "short",
      format: "integer",
      unit: tr("lots_unit"),
      colour: "none",
      read: (d) =>
        d.short
          ? {
              value: d.short.balance,
              ...vsPrev(d.short.balance, d.short.prev, "signed_integer"),
              mood: mood("short", d.short.percentile),
            }
          : null,
    },
    {
      id: "trust",
      group: "position",
      title: tr("card_trust"),
      indicator: "trust_net",
      format: "signed_yi",
      unit: yi,
      colour: "updown",
      read: (d) => (d.trust ? { value: d.trust.net } : null),
    },
    {
      id: "dealer",
      group: "position",
      title: tr("card_dealer"),
      indicator: "dealer_net",
      format: "signed_yi",
      unit: yi,
      colour: "updown",
      read: (d) => (d.dealer ? { value: d.dealer.net } : null),
    },
    {
      id: "futures",
      group: "position",
      title: tr("card_futures"),
      indicator: "futures_oi",
      format: "signed_integer",
      unit: tr("futures_unit"),
      colour: "updown",
      read: () =>
        fo
          ? {
              value: fo.net,
              ...(fo.change_1d === null
                ? {}
                : { sub: tr("card_vs_prev", { change: formatMetric("signed_integer", fo.change_1d) }), subSign: fo.change_1d }),
              mood: mood("futures_oi", fo.net),
            }
          : null,
    },
    {
      id: "cycle",
      group: "position",
      title: tr("card_cycle"),
      indicator: "cycle_signal",
      format: "text",
      colour: "none",
      read: (d) =>
        d.cycle
          ? { value: tr("card_cycle_value", { signal: d.cycle.signal, score: d.cycle.score }), sub: d.cycle.month }
          : null,
    },
  ];

  const us: MetricDef[] = m.us.map((u) => ({
    id: u.symbol,
    group: "trend",
    title: u.name,
    format: "number",
    colour: "none",
    read: () => ({
      value: u.close,
      ...(u.change_1d === undefined ? {} : { sub: tr("card_day", { pct: pct(u.change_1d) }), subSign: u.change_1d }),
    }),
  }));

  // the 產業追蹤 tiles (official industries, then AI themes): the day's average change
  const tiles = [...(m.industry_map?.industries ?? []).map((i) => ({ name: i.industry, key: i.industry, change: i.change, count: i.count })),
    ...(m.industry_map?.themes ?? []).map((i) => ({ name: i.industry, key: i.key, change: i.change, count: i.count }))];
  const industries: MetricDef[] = tiles.map((i) => ({
    id: `industry:${i.key}`,
    group: "industry",
    title: tr("card_industry", { name: i.name }),
    indicator: "industry_track",
    format: "signed_pct",
    colour: "updown",
    read: () => (i.change === null ? null : { value: i.change, sub: tr("card_industry_day") }),
  }));

  return [...fixed, ...us, ...industries];
}

/** Today's card for a metric, or null when there is no value. */
export function metricCard(def: MetricDef, m: MarketDoc): MetricCard | null {
  const r = def.read(m);
  if (!r) return null;
  return {
    id: def.id,
    group: def.group,
    label: def.title,
    value: formatMetric(def.format, r.value),
    ...(def.unit && { unit: def.unit }),
    ...(def.colour === "updown" && typeof r.value === "number" && { sign: r.value }),
    ...(r.sub !== undefined && { sub: r.sub }),
    ...(r.subSign !== undefined && { subSign: r.subSign }),
    mood: r.mood ?? null,
  };
}

/** The default three cards (unchanged from before the registry). */
export const DEFAULT_CARDS = ["valuation", "foreign", "alerts"] as const;
