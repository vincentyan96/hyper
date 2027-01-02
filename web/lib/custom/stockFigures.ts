// One stock's modules for the 客製化 page (spec C1): the figures of each module, or a short line for
// modules without figures of their own. Read from /data/<code>.json as they are, nothing recalculated.
import { stockHref } from "@/lib/custom/links";
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import type { Figure, Tr } from "@/lib/metrics/figures";
import { MODULES } from "@/lib/modules/registry";
import type { Stock } from "@/lib/types";

export interface StockModule {
  id: string;
  title: string;
  /** opens the module on the stock page */
  href: string;
  figures: Figure[];
  /** shown when there are no figures */
  line?: string;
}

type Item = Omit<Figure, "section"> | null | undefined | false;
const pct = (v: number) => `${v > 0 ? "+" : ""}${formatPercent(v)}`;
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "-" : ""}${formatNumber(Math.abs(v), 0)}`;
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const MOOD_DOT = { green: "var(--color-good)", yellow: "var(--color-fair)", red: "var(--color-poor)" } as const;

function healthItems(s: Stock, tr: Tr): Item[] {
  const word = s.health_mood && { value: tr(`mood_word_${s.health_mood}`), dot: MOOD_DOT[s.health_mood] };
  const value = (dimension: string, key: string) => s.health.find((h) => h.dimension === dimension)?.values[key];
  const row = (id: string, dimension: string, format: (v: number) => string, unit?: string, colour = false): Item => {
    const v = value(dimension, id);
    return isNumber(v) && { id, label: tr(`custom_v_${id}`), value: format(v), ...(unit && { unit }), ...(colour && { sign: v }), ...(s.financials_period && { sub: s.financials_period }) };
  };
  return [
    word && { id: "overall", label: tr("health_overall_title"), ...word, ...(s.financials_period && { sub: s.financials_period }) },
    row("revenue_yoy", "growth", pct, undefined, true),
    row("eps_ttm_yoy", "growth", pct, undefined, true),
    row("eps_ttm", "growth", (v) => formatNumber(v), tr("custom_yuan")),
    row("ratio", "quality", (v) => formatNumber(v), tr("group_unit_times")),
    row("debt_ratio", "safety", formatPercent),
    row("current_ratio", "safety", formatPercent),
    row("positive_quarters", "stability", (v) => `${v} / 8`),
  ];
}

function moduleItems(s: Stock, id: string, tr: Tr): Item[] {
  switch (id) {
    case "health":
      return healthItems(s, tr);
    case "valuation": {
      const v = s.valuation;
      if (!v.available || v.current === null) return [];
      return [
        { id: "current", label: tr(`custom_v_${v.metric ?? "pe"}`), value: formatOneDecimal(v.current), unit: tr("group_unit_times"), ...(v.label && { sub: v.label }) },
        v.percentile !== null && { id: "percentile", label: tr("custom_v_percentile"), value: formatPercent(v.percentile), ...(v.years && { sub: tr("custom_years", { years: v.years }) }) },
        v.dividend_yield !== null && { id: "yield", label: tr("conclusion_yield"), value: formatPercent(v.dividend_yield) },
      ];
    }
    case "dividends": {
      const y = s.dividends.yield?.current ?? s.valuation.dividend_yield;
      const next = s.dividends.next;
      // the newest entry may be an announced date still ahead, which is `next`
      const last = s.dividends.events?.find((e) => !e.upcoming);
      return [
        isNumber(y) && { id: "yield", label: tr("conclusion_yield"), value: formatPercent(y), ...(s.dividends.yield && { sub: s.dividends.yield.label }) },
        next && { id: "next", label: tr("custom_v_next_ex"), value: next.ex_date.slice(5).replace("-", "/"), ...(next.cash !== null && { sub: tr("custom_cash", { cash: formatNumber(next.cash) }) }) },
        last && { id: "last", label: tr("custom_v_last_ex"), value: last.ex_date.slice(2).replaceAll("-", "/") },
      ];
    }
    case "kline":
      return s.price
        ? [{ id: "close", label: tr("custom_v_close"), value: formatNumber(s.price.close), sub: pct(s.price.change_pct), subSign: s.price.change_pct }]
        : [];
    case "returns":
      return ["5", "20", "60", "120", "250"].map((d) => {
        const v = s.technical?.returns[d];
        return isNumber(v) && { id: d, label: tr(`tech_return_${d}`), value: pct(v), sign: v };
      });
    case "holders":
      return (s.holders?.slices ?? []).map((x) => ({
        id: x.key, label: tr(`holders_${x.key}`), value: formatPercent(x.ratio), sub: tr("holders_col_ratio"),
      }));
    case "chips":
      return (["foreign", "trust", "dealer"] as const).flatMap((k) =>
        (["5", "20"] as const).map((d) => {
          const v = s.chips?.net[k]?.[d];
          return isNumber(v) && { id: `${k}:${d}`, label: tr(`week_flow_${k}`), value: signed(v), unit: tr("lots_unit"), sign: v, sub: tr(`chips_${d}d`) };
        }),
      );
    case "margin": {
      const m = s.chips?.margin;
      if (!m) return [];
      const change = (v: number | null | undefined) => isNumber(v) && { sub: tr("chips_change_5d", { change: signed(v) }), subSign: v };
      return [
        { id: "balance", label: tr("chips_margin_balance"), value: formatNumber(m.balance, 0), unit: tr("lots_unit"), ...change(m.change["5"]) },
        { id: "short", label: tr("chips_short_balance"), value: formatNumber(m.short, 0), unit: tr("lots_unit"), ...change(m.short_change["5"]) },
        m.usage !== null && { id: "usage", label: tr("chips_margin_usage"), value: formatPercent(m.usage) },
      ];
    }
    case "moat": {
      const m = s.industry_view?.margin;
      return m
        ? [
            { id: "latest", label: tr("custom_v_margin"), value: formatPercent(m.latest), sub: m.to },
            { id: "mean", label: tr("custom_v_margin"), value: formatPercent(m.mean), sub: tr("iv_margin_mean") },
          ]
        : [];
    }
    case "credit": {
      const c = s.credit;
      return c
        ? [
            { id: "borrowing", label: tr("risk_credit_ratio"), value: formatPercent(c.borrowing_ratio), sub: c.period },
            { id: "cash", label: tr("risk_credit_cash"), ...(c.cash_to_short === null ? { value: "—", sub: tr("risk_credit_cash_none") } : { value: formatNumber(c.cash_to_short), unit: tr("group_unit_times"), sub: c.period }) },
          ]
        : [];
    }
    case "stress":
      return [
        s.risk && { id: "drawdown", label: tr("risk_current"), value: pct(s.risk.current_drawdown) },
        isNumber(s.stress?.beta) && { id: "beta", label: tr("risk_beta"), value: formatNumber(s.stress.beta) },
        s.risk && { id: "volatility", label: tr("risk_volatility"), value: formatPercent(s.risk.volatility) },
      ];
    default:
      return [];
  }
}

function moduleLine(s: Stock, id: string): string | undefined {
  if (id === "news") return s.news?.[0]?.subject;
  if (id === "position" || id === "outlook") return s.company_report ? Object.values(s.company_report[id]).flat()[0] : undefined;
  if (id === "lifecycle") return s.industry_view?.report?.lifecycle[0]?.text;
  if (id === "peers") return s.peer_table_group;
  return undefined;
}

/** The stock page leaves these two out when there is nothing in them. */
function onStockPage(s: Stock, id: string): boolean {
  if (id === "events") return s.share_events.length > 0 || s.warnings.length > 0;
  if (id === "margin") return Boolean(s.chips?.margin);
  return true;
}

/** Every module of the stock page, in page order. */
export function stockModules(s: Stock, tr: Tr): StockModule[] {
  return (Object.keys(MODULES) as (keyof typeof MODULES)[])
    .filter((p) => p.startsWith("stock-"))
    .flatMap((page) =>
      MODULES[page].filter((m) => onStockPage(s, m.id)).map((m) => {
        const title = tr(m.title);
        const line = moduleLine(s, m.id);
        return {
          id: m.id,
          title,
          href: stockHref(s.code, m.id),
          figures: moduleItems(s, m.id, tr)
            .filter((i): i is Omit<Figure, "section"> => Boolean(i))
            .map((i) => ({ ...i, section: title })),
          ...(line && { line }),
        };
      }),
    );
}
