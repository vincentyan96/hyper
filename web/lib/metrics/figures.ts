// Every single market number that can be picked on its own: for the middle of a module (spec M18)
// and for the 客製化 page (C1). One list per market module, in the order the picker shows them.
// Pure functions: the caller passes the copy lookup in, and numbers come from market.json as they are.
import { SIGNAL_FILL } from "@/lib/cycle";
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import { isMainPeriod, periodKey } from "@/lib/periods";
import { type Mood, mood } from "@/lib/status/moodRules";
import type { BalanceSummary, GroupTile, MarketDoc, ValuationPosition } from "@/lib/types";

/** One number, formatted for display. */
export interface Figure {
  id: string;
  /** heading it is listed under in the picker */
  section: string;
  label: string;
  value: string;
  unit?: string;
  /** sign for the red-up / green-down colour; omitted for levels */
  sign?: number;
  sub?: string;
  subSign?: number;
  mood?: Mood | null;
  /** a colour dot before the value (business-cycle signal) */
  dot?: string;
  /** no longer offered in the pickers; still shown to a reader who picked it earlier */
  retired?: boolean;
}

/** Copy lookup: a key in copy_zh_tw.yaml (ui section) with optional {placeholders}. */
export type Tr = (key: string, values?: Record<string, string | number>) => string;

export const FIGURE_MODULES = [
  "report",
  "week",
  "move",
  "attribution",
  "position",
  "flows",
  "industry_map",
  "industry_track",
] as const;
export type FigureModule = (typeof FIGURE_MODULES)[number];

const plus = (v: number) => (v > 0 ? "+" : v < 0 ? "-" : "");
const pct = (v: number) => `${v > 0 ? "+" : ""}${formatPercent(v)}`;
const yi = (v: number) => `${plus(v)}${formatOneDecimal(Math.abs(v) / 1e8)}`;
const int = (v: number) => `${plus(v)}${formatNumber(Math.abs(v), 0)}`;
const points = (v: number) => `${plus(v)}${formatOneDecimal(Math.abs(v))}`;
const day = (iso: string) => iso.slice(5).replace("-", "/");

type Item = Omit<Figure, "section"> | null | undefined | false;
const section = (name: string, items: Item[]): Figure[] =>
  items.filter((i): i is Omit<Figure, "section"> => Boolean(i)).map((i) => ({ ...i, section: name }));

type Flow = "foreign" | "trust" | "dealer" | "margin" | "short" | "futures";
export const FLOW_KEYS: readonly Flow[] = ["foreign", "trust", "dealer", "margin", "short", "futures"];
export type { Flow as FlowKey };

/** The indices of 本週事件, by their key in market.week. */
export const WEEK_INDICES = ["taiex", "tpex", "vix", "spx", "dji", "ixic", "sox"] as const;
export type WeekIndex = (typeof WEEK_INDICES)[number];

export interface FlowWeek {
  key: Flow;
  label: string;
  unit: string;
  total: string;
  sign: number;
  /** a balance: the daily amounts are its changes, not trades */
  balance: boolean;
  days: { date: string; value: number; text: string }[];
}

const flowFormat = (key: Flow) => (key === "short" || key === "futures" ? int : yi);
const flowUnit = (key: Flow, tr: Tr) =>
  key === "short" ? tr("lots_unit") : key === "futures" ? tr("futures_unit") : tr("flows_unit_yi");

/** This week's daily amounts per flow: net buying of the investors, changes of the balances. */
export function flowWeeks(m: MarketDoc, tr: Tr): FlowWeek[] {
  return FLOW_KEYS.flatMap((key) => {
    const w = m[key]?.week;
    if (!w) return [];
    const f = flowFormat(key);
    return [{
      key,
      label: tr(`week_flow_${key}`),
      unit: flowUnit(key, tr),
      total: f(w.total),
      sign: w.total,
      balance: key === "margin" || key === "short" || key === "futures",
      days: w.days.map((d) => ({ ...d, text: f(d.value) })),
    }];
  });
}

export interface WeekTile {
  key: WeekIndex;
  label: string;
  level: string;
  change: number;
  /** a price takes the up / down colours, VIX does not */
  price: boolean;
}

export function weekTiles(m: MarketDoc, tr: Tr): WeekTile[] {
  return WEEK_INDICES.flatMap((key) => {
    const w = m.week?.[key];
    if (!w) return [];
    return [{ key, label: tr(`week_index_${key}`), level: formatNumber(w.to), change: w.change, price: key !== "vix" }];
  });
}

const PERIOD_ORDER = [5, 10, 20, 30, 60];
const retired = (days: number) => (days === 1 || isMainPeriod(days) ? {} : { retired: true });

function indexPeriods(prefix: string, items: { days: number; change: number }[] | undefined, tr: Tr): Item[] {
  return PERIOD_ORDER.map((n) => {
    const p = items?.find((x) => x.days === n);
    return p && { id: `${prefix}:${n}`, label: tr("fig_index_days", { name: tr(`fig_name_${prefix}`), period: tr(periodKey(n)) }), value: pct(p.change), sign: p.change, ...retired(n) };
  });
}

function reportFigures(m: MarketDoc, tr: Tr): Figure[] {
  const idx = m.index;
  const e = m.report?.earnings;
  const pe = m.valuation?.pe;
  return [
    ...section(tr("digest_tw"), [
      idx && { id: "taiex", label: tr("digest_taiex"), value: formatNumber(idx.close), ...(idx.change_pct !== null && { sub: pct(idx.change_pct), subSign: idx.change_pct }) },
      idx?.ytd != null && { id: "taiex:ytd", label: tr("fig_taiex_ytd"), value: pct(idx.ytd), sign: idx.ytd },
      ...indexPeriods("taiex", m.periods?.items, tr),
      m.tpex && { id: "tpex", label: tr("digest_tpex"), value: formatNumber(m.tpex.close), sub: pct(m.tpex.change_pct), subSign: m.tpex.change_pct },
      ...indexPeriods("tpex", m.tpex?.periods, tr),
    ]),
    ...section(tr("digest_us"), [
      ...m.us.map((u) => ({ id: u.symbol, label: u.name, value: formatNumber(u.close), ...(u.change_1d != null && { sub: pct(u.change_1d), subSign: u.change_1d }) })),
      // VIX is not a price: its change has no up / down colours
      m.vix && { id: "vix", label: tr("week_vix"), value: formatNumber(m.vix.close), ...(m.vix.change_1d !== undefined && { sub: pct(m.vix.change_1d) }) },
    ]),
    ...section(tr("digest_fund"), [
      m.cycle && { id: "cycle", label: tr("digest_cycle"), value: `${m.cycle.signal}燈`, sub: tr("glance_cycle_score", { score: m.cycle.score }), dot: SIGNAL_FILL[m.cycle.signal] },
      pe && { id: "pe", label: tr("digest_pe"), value: formatOneDecimal(pe.current), unit: tr("group_unit_times"), mood: mood("market_pe", pe.percentile) },
      e && { id: "revenue", label: tr("digest_revenue"), value: pct(e.revenue_yoy_median), sign: e.revenue_yoy_median, sub: e.period },
      e && { id: "eps", label: tr("digest_eps_share"), value: formatPercent(e.eps_growth_share), sub: e.period },
    ]),
    ...section(tr("digest_flows"), FLOW_KEYS.map((k) => flowLatest(m, k, tr))),
  ];
}

/** Latest value of one flow: the day's net buying, or the balance with its change from the day before. */
function flowLatest(m: MarketDoc, key: Flow, tr: Tr): Item {
  const label = tr(`week_flow_${key}`);
  const unit = flowUnit(key, tr);
  if (key === "futures") {
    const f = m.futures?.investors.find((i) => i.key === "foreign");
    return f && { id: key, label, value: int(f.net), unit, sign: f.net, ...(f.change_1d !== null && { sub: tr("card_vs_prev", { change: int(f.change_1d) }), subSign: f.change_1d }) };
  }
  if (key === "margin" || key === "short") {
    const b = m[key];
    if (!b) return null;
    const change = b.balance - b.prev;
    return { id: key, label, value: key === "margin" ? formatOneDecimal(b.balance / 1e8) : formatNumber(b.balance, 0), unit, sub: tr("card_vs_prev", { change: flowFormat(key)(change) }), subSign: change };
  }
  const n = m[key];
  return n && { id: key, label, value: yi(n.net), unit, sign: n.net, sub: day(n.as_of) };
}

function weekFigures(m: MarketDoc, tr: Tr): Figure[] {
  return [
    ...section(tr("fig_week_index"), weekTiles(m, tr).map((w) => ({
      id: w.key, label: w.label, value: pct(w.change), sub: w.level, ...(w.price && { sign: w.change }),
    }))),
    ...section(tr("fig_week_flow"), flowWeeks(m, tr).map((w) => ({ id: `flow:${w.key}`, label: w.label, value: w.total, unit: w.unit, sign: w.sign }))),
  ];
}

function moveFigures(m: MarketDoc, tr: Tr): Figure[] {
  return [
    ...section(tr("digest_taiex"), indexPeriods("taiex", m.periods?.items, tr)),
    ...section(tr("digest_tpex"), indexPeriods("tpex", m.tpex?.periods, tr)),
  ];
}

function attributionFigures(m: MarketDoc, tr: Tr): Figure[] {
  const a = m.attribution;
  if (!a) return [];
  const unit = tr("card_points_unit");
  // picked by rank, not by company: the companies change every day
  const ranks = (side: "up" | "down") =>
    a[side].slice(0, 5).map((s, i) => ({ id: `${side}:${i + 1}`, label: tr(`fig_attr_${side}`, { rank: i + 1 }), value: points(s.points), unit, sign: s.points, sub: s.name }));
  const rising = a.industries.filter((i) => i.points > 0).slice(0, 3);
  const falling = a.industries.filter((i) => i.points < 0).slice(-3).reverse();
  return [
    ...section(tr("attr_up_title"), ranks("up")),
    ...section(tr("attr_down_title"), ranks("down")),
    ...section(tr("attr_breadth_title"), [
      { id: "advancers", label: tr("glance_rising_stocks"), value: formatNumber(a.advancers, 0), unit: tr("fig_companies"), sign: 1 },
      { id: "decliners", label: tr("fig_falling_stocks"), value: formatNumber(a.decliners, 0), unit: tr("fig_companies"), sign: -1 },
    ]),
    ...section(tr("attr_industry_title"), [
      ...rising.map((x, i) => ({ id: `ind_up:${i + 1}`, label: tr("fig_attr_ind_up", { rank: i + 1 }), value: points(x.points), unit, sign: x.points, sub: x.name })),
      ...falling.map((x, i) => ({ id: `ind_down:${i + 1}`, label: tr("fig_attr_ind_down", { rank: i + 1 }), value: points(x.points), unit, sign: x.points, sub: x.name })),
    ]),
  ];
}

/** Valuation is compared with one, three and five years; a few weeks say little about a multiple. */
export const isLongWindow = (key: string) => key.endsWith("_year") || key.endsWith("_years");

function valuationItems(key: "pe" | "pb", v: ValuationPosition | null | undefined, tr: Tr): Item[] {
  if (!v) return [];
  const name = tr(`fig_${key}`);
  const unit = tr("group_unit_times");
  return [
    { id: key, label: name, value: formatOneDecimal(v.current), unit, ...(v.status && { sub: v.status.badge }) },
    ...v.windows.map((w) => ({ id: `${key}:${w.key}`, label: name, value: formatPercent(w.percentile), sub: tr("fig_position", { window: tr(`win_${w.key}`) }), ...(!isLongWindow(w.key) && { retired: true }) })),
    ...[...(v.year_ends ?? [])].reverse().map((y) => ({ id: `${key}:${y.year}`, label: name, value: formatOneDecimal(y.value), unit, sub: tr("fig_year_end", { year: y.year }) })),
  ];
}

function positionFigures(m: MarketDoc, tr: Tr): Figure[] {
  const th = m.thermometer;
  const c = m.cycle;
  const vix = m.vix;
  const vp = m.vix_position;
  // each finished year's December signal, newest first
  const decembers = (c?.history ?? []).filter((h) => h.month.endsWith("-12") && h.month !== c?.month).reverse();
  return [
    ...section(tr("tab_valuation"), [...valuationItems("pe", m.valuation?.pe, tr), ...valuationItems("pb", m.valuation?.pb, tr)]),
    ...section(tr("tab_thermo"), th ? [
      { id: "thermo", label: tr("tab_thermo"), value: formatPercent(th.median), ...(th.status && { sub: th.status.badge }) },
      ...(["low", "mid", "high"] as const).map((z) => ({ id: `thermo:${z}`, label: tr("fig_thermo_zone", { zone: tr(`percentile_${z}`) }), value: formatNumber(th.zones[z], 0), unit: tr("group_unit_stocks") })),
    ] : []),
    ...section(tr("tab_cycle"), c ? [
      { id: "cycle", label: tr("tab_cycle"), value: `${c.signal}燈`, sub: tr("glance_cycle_score", { score: c.score }), dot: SIGNAL_FILL[c.signal] },
      ...decembers.map((h) => ({ id: `cycle:${h.month.slice(0, 4)}`, label: tr("tab_cycle"), value: `${h.signal}燈`, sub: tr("fig_cycle_year", { year: h.month.slice(0, 4), score: h.score }), dot: SIGNAL_FILL[h.signal] })),
    ] : []),
    ...section(tr("tab_vix"), [
      vix && { id: "vix", label: tr("week_vix"), value: formatNumber(vix.close), ...(vp?.status && { sub: vp.status.badge }) },
      vp && { id: "vix:position", label: tr("week_vix"), value: formatPercent(vp.percentile), sub: tr("fig_vix_position", { year: vp.since.slice(0, 4) }) },
      ...[...(vp?.year_ends ?? [])].reverse().map((y) => ({ id: `vix:${y.year}`, label: tr("week_vix"), value: formatNumber(y.value), sub: tr("fig_year_end", { year: y.year }) })),
    ]),
  ];
}

function flowsFigures(m: MarketDoc, tr: Tr): Figure[] {
  const balance = (key: "margin" | "short", b: BalanceSummary | null | undefined): Item[] =>
    (b?.periods ?? []).map((p) => ({ id: `${key}:${p.days}`, label: tr(`week_flow_${key}`), value: flowFormat(key)(p.change), unit: flowUnit(key, tr), sign: p.change, sub: tr("fig_change_days", { period: tr(periodKey(p.days)) }), ...retired(p.days) }));
  return FLOW_KEYS.flatMap((key) => {
    const name = tr(`week_flow_${key}`);
    const latest = flowLatest(m, key, tr);
    if (!latest) return [];
    const periods: Item[] =
      key === "margin" || key === "short"
        ? balance(key, m[key])
        : key === "futures"
          ? (m.futures?.periods ?? []).map((p) => ({ id: `${key}:${p.days}`, label: name, value: int(p.change), unit: flowUnit(key, tr), sign: p.change, sub: tr("fig_change_days", { period: tr(periodKey(p.days)) }), ...retired(p.days) }))
          // one day is the latest value above
          : (m[key]?.periods ?? []).filter((p) => p.days > 1).map((p) => ({ id: `${key}:${p.days}`, label: name, value: yi(p.net), unit: flowUnit(key, tr), sign: p.net, sub: tr("fig_sum_days", { period: tr(periodKey(p.days)) }), ...retired(p.days) }));
    return section(name, [latest, ...periods]);
  });
}

function groupFigures(m: MarketDoc, groups: GroupTile[], tr: Tr): Figure[] {
  const zones = (m.industry_map?.industries ?? []).filter((i) => i.valuation_zone);
  const pe = (kind: GroupTile["kind"]) =>
    groups.filter((g) => g.kind === kind && g.avg_pe !== null)
      .map((g) => ({ id: g.key, label: g.name, value: formatOneDecimal(g.avg_pe as number), unit: tr("group_unit_times"), sub: tr("glance_group_pe") }));
  return [
    ...section(tr("fig_zone_counts"), (["low", "mid", "high"] as const).map((z) => ({
      id: `zone:${z}`, label: tr(`percentile_${z}`), value: formatNumber(zones.filter((i) => i.valuation_zone === z).length, 0), unit: tr("fig_industries"),
    }))),
    ...section(tr("group_kind_ai"), pe("ai")),
    ...section(tr("group_kind_official"), pe("official")),
  ];
}

function trackFigures(m: MarketDoc, tr: Tr): Figure[] {
  const rows = m.industry_map?.industries ?? [];
  return [
    ...section(tr("pt_valuation"), rows.map((i) => i.valuation_median !== null && {
      id: `val:${i.industry}`, label: i.industry, value: formatPercent(i.valuation_median), sub: tr("pt_valuation"),
    })),
    ...section(tr("fig_revenue_yoy"), rows.map((i) => i.revenue_yoy_median !== null && {
      id: `rev:${i.industry}`, label: i.industry, value: pct(i.revenue_yoy_median), sign: i.revenue_yoy_median, sub: tr("fig_revenue_yoy"),
    })),
  ];
}

export function marketFigures(m: MarketDoc, groups: GroupTile[], tr: Tr): Record<FigureModule, Figure[]> {
  return {
    report: reportFigures(m, tr),
    week: weekFigures(m, tr),
    move: moveFigures(m, tr),
    attribution: attributionFigures(m, tr),
    position: positionFigures(m, tr),
    flows: flowsFigures(m, tr),
    industry_map: groupFigures(m, groups, tr),
    industry_track: trackFigures(m, tr),
  };
}

/** What each module shows until the reader picks (spec M18 for the ones it names). */
export function defaultPicks(m: MarketDoc): Record<FigureModule, string[]> {
  // the three industries with the most covered stocks
  const biggest = [...(m.industry_map?.industries ?? [])]
    .filter((i) => i.valuation_median !== null)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
  return {
    report: ["taiex", "^GSPC", "cycle"],
    week: ["taiex", "spx", "vix"],
    move: ["taiex:5", "taiex:20", "taiex:60"],
    attribution: ["up:1", "down:1", "advancers"],
    position: ["pe", "thermo", "cycle"],
    flows: ["foreign", "trust", "dealer"],
    industry_map: ["zone:low", "zone:mid", "zone:high"],
    industry_track: biggest.map((i) => `val:${i.industry}`),
  };
}
