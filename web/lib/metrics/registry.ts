// Metric registry: every market number that can be shown as a summary card (the three cards at
// the top of 看重點). Each entry has an id, a title, a reader over market.json, a display format
// and unit, and a colour rule. Pure functions: the caller passes the copy lookup in.
//
// `indicator` points at the entry in content/indicators.yaml, the one glossary the site keeps
// (definitions for ⓘ panels, the glossary page and the metric popovers); no second list is kept.
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import { type Mood, mood } from "@/lib/status/moodRules";
import type { MarketDoc } from "@/lib/types";

/** The picker groups of the 看重點 cards (Vincent 2026-12-15): 重大事件, 盤勢, 位階與資金.
 * Industry tiles are not offered here; they are picked in 看分析 (lib/metrics/industry.ts). */
export type MetricGroup = "events" | "trend" | "position";
export const METRIC_GROUPS: readonly MetricGroup[] = ["events", "trend", "position"];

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

/** Every metric the 看重點 cards can offer, fixed ones first, then one per US index. */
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
      id: "ev_index",
      group: "events",
      title: tr("card_ev_index"),
      indicator: "index_move",
      format: "signed_pct",
      colour: "updown",
      read: (d) =>
        d.index?.change_pct === null || d.index?.change_pct === undefined
          ? null
          : { value: d.index.change_pct, sub: tr("card_ev_index_sub", { date: d.index.as_of.slice(5).replace("-", "/") }) },
    },
    {
      id: "ev_next",
      group: "events",
      title: tr("card_ev_next"),
      format: "text",
      colour: "none",
      read: (d) => {
        const today = d.dates?.quotes ?? d.generated_at.slice(0, 10);
        const e = (d.events_3m ?? []).find((x) => x.date >= today);
        return e ? { value: e.date.slice(5).replace("-", "/"), sub: e.name } : null;
      },
    },
    {
      id: "ev_exdiv",
      group: "events",
      title: tr("card_ev_exdiv"),
      format: "text",
      colour: "none",
      read: (d) => {
        const today = d.dates?.quotes ?? d.generated_at.slice(0, 10);
        const end = new Date(Date.parse(today) + 7 * 86400000).toISOString().slice(0, 10);
        const list = (d.events_3m ?? []).filter((x) => x.kind === "dividend" && x.date >= today && x.date <= end);
        return { value: tr("card_ev_exdiv_value", { count: list.length }), ...(list[0] && { sub: list[0].name }) };
      },
    },
    {
      id: "ev_facts",
      group: "events",
      title: tr("card_ev_facts"),
      format: "text",
      colour: "none",
      read: (d) =>
        d.events.length ? { value: tr("card_ev_facts_value", { count: d.events.length }), sub: d.events[0] } : null,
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

  return [...fixed, ...us];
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

/** The default three cards: one per picker group. */
export const DEFAULT_CARDS = ["ev_index", "valuation", "foreign"] as const;
