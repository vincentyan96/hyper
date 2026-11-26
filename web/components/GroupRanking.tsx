"use client";

import Link from "next/link";
import { useState } from "react";

import MetricTip, { type MetricDefinition, type MetricTipLabels } from "@/components/MetricTip";
import StarNote, { BulbIcon } from "@/components/StarNote";
import { formatOneDecimal, formatPercent } from "@/lib/format";
import { type CellMetric, RANK_METRICS, type RankedRow } from "@/lib/industry/groups";

export interface GroupRankingText {
  podium: string;
  total: string;
  om: string;
  revenue: string;
  profit: string;
  yoy: string;
  qoq: string;
  fpe: string;
  fcfm: string;
  roe: string;
  peg: string;
  eps_yoy: string;
  /** "{period}" -> 財報 2026Q3 */
  period: string;
  /** suffixes of the time basis: trailing four quarters, single quarter */
  ttm: string;
  single: string;
  times: string;
  why_label: string;
  /** "{name}：{ranks}" with ranks joined by 、 */
  why_line: string;
  /** "{metric} 第 {n} 名" */
  why_rank: string;
  why_growth: string;
  why_method: string;
  why_footer: string;
  show_all: string;
  show_less: string;
  /** what a tap on each metric cell shows, from content/indicators.yaml */
  defs: Record<CellMetric, MetricDefinition>;
  tip: MetricTipLabels;
}



// gold, silver and bronze for the top three of the combined order
const MEDAL = {
  1: { ring: "ring-[#d4a72c]/60", bg: "bg-[#d4a72c]/12", dot: "bg-[#d4a72c]" },
  2: { ring: "ring-[#9aa3ad]/60", bg: "bg-[#9aa3ad]/12", dot: "bg-[#9aa3ad]" },
  3: { ring: "ring-[#b8763e]/60", bg: "bg-[#b8763e]/12", dot: "bg-[#b8763e]" },
} as const;

function Medal({ place, size = 28 }: { place: 1 | 2 | 3; size?: number }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold text-white shadow-sm ${MEDAL[place].dot}`}
      style={{ width: size, height: size, fontSize: size * 0.48 }}
    >
      {place}
    </span>
  );
}

const pct = (v: number | null) => (v === null ? "—" : formatPercent(v));
const signedPct = (v: number | null) =>
  v === null ? "—" : `${v > 0 ? "+" : v < 0 ? "-" : ""}${formatPercent(Math.abs(v))}`;
const tone = (v: number | null) =>
  v === null ? "text-muted" : v > 0 ? "text-price-up" : v < 0 ? "text-price-down" : "text-ink";

const formatNumber2 = (v: number) => v.toFixed(2);

function metricName(k: (typeof RANK_METRICS)[number], text: GroupRankingText): string {
  return { operating_margin: text.om, growth: text.why_growth, forward_pe: text.fpe, fcf_margin: text.fcfm, roe: text.roe }[k];
}

function Cell({
  label,
  basis,
  def,
  tip,
  children,
}: {
  label: string;
  basis?: string;
  def: MetricDefinition;
  tip: MetricTipLabels;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <MetricTip def={def} labels={tip} className="rounded-xl bg-paper px-2.5 py-2 hover:bg-rule/40">
        <span className="block truncate text-[11px] text-muted">
          {label}
          {basis && <span className="ml-1 text-[10px]">{basis}</span>}
        </span>
        <span className="mt-0.5 block text-[15px] font-semibold tabular-nums text-ink">{children}</span>
      </MetricTip>
    </div>
  );
}

function Growth({
  label,
  yoy,
  qoq,
  def,
  text,
}: {
  label: string;
  yoy: number | null;
  qoq: number | null;
  def: MetricDefinition;
  text: GroupRankingText;
}) {
  return (
    <Cell label={label} basis={text.single} def={def} tip={text.tip}>
      <span className="flex flex-wrap gap-x-2 text-[13px]">
        <span className={tone(yoy)}>
          <span className="mr-0.5 text-[10px] font-normal text-muted">{text.yoy}</span>
          {signedPct(yoy)}
        </span>
        <span className={tone(qoq)}>
          <span className="mr-0.5 text-[10px] font-normal text-muted">{text.qoq}</span>
          {signedPct(qoq)}
        </span>
      </span>
    </Cell>
  );
}

// The industry page: the combined top three as medal cards, then every member with its five metrics
// in combined order. Numbers only; the order is a calculation on reported figures, not a judgement.
export default function GroupRanking({
  rows,
  text,
  limit,
  self,
}: {
  rows: RankedRow[];
  text: GroupRankingText;
  limit: number;
  /** the stock page's own stock: outlined, and kept in the list when it ranks below the limit */
  self?: string;
}) {
  const [all, setAll] = useState(false);
  const d = text.defs;
  const top = rows.filter((r) => r.place !== null);
  const first = rows.slice(0, limit);
  const own = self && !first.some((r) => r.code === self) ? rows.find((r) => r.code === self) : undefined;
  const shown = all ? rows : own ? [...first, own] : first;
  const name = (r: RankedRow) => (
    <Link href={`/stock/${r.code}/`} className="font-semibold text-ink hover:text-brand">
      {r.name}
    </Link>
  );
  return (
    <div className="space-y-5">
      {top.length > 0 && (
        <section aria-label={text.podium} className="space-y-2">
          <h2 className="flex items-center justify-between gap-2 text-sm font-semibold text-ink">
            {text.podium}
            <StarNote label={text.why_label} icon={<BulbIcon />}>
              <span className="block font-medium text-ink">{text.why_label}</span>
              {top.map((r) => (
                <span key={r.code} className="block">
                  {text.why_line
                    .replace("{name}", r.name)
                    .replace(
                      "{ranks}",
                      RANK_METRICS.map((k) =>
                        text.why_rank
                          .replace("{metric}", k === "growth" ? text.why_growth : metricName(k, text))
                          .replace("{n}", formatOneDecimal(r.ranks[k]).replace(/\.0$/, "")),
                      ).join("、"),
                    )}
                </span>
              ))}
              <span className="block">{text.why_method}</span>
              <span className="block font-medium text-ink">{text.why_footer}</span>
            </StarNote>
          </h2>
          <ol className="grid grid-cols-3 gap-2">
            {top.map((r) => (
              <li
                key={r.code}
                className={`flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-center ring-1 ring-inset ${MEDAL[r.place!].bg} ${MEDAL[r.place!].ring}`}
              >
                <Medal place={r.place!} size={32} />
                <span className="w-full truncate text-sm">{name(r)}</span>
                <span className="text-[11px] tabular-nums text-muted">{r.code}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <ol className="space-y-3">
        {shown.map((r) => (
          <li
            key={r.code}
            aria-current={r.code === self ? "true" : undefined}
            className={`space-y-2.5 rounded-2xl p-3 ring-inset ${r.code === self ? "ring-2 ring-brand" : "ring-1"} ${r.place ? `${MEDAL[r.place].bg} ${r.code === self ? "" : MEDAL[r.place].ring}` : r.code === self ? "" : "ring-rule"}`}
          >
            <div className="flex items-center gap-3">
              {r.place ? (
                <Medal place={r.place} />
              ) : (
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-paper text-xs tabular-nums text-muted">
                  {r.missing < 2 ? rows.indexOf(r) + 1 : "–"}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">
                {name(r)}
                <span className="ml-1.5 text-xs tabular-nums text-muted">{r.code}</span>
                {r.period && (
                  <span className="ml-1.5 text-[11px] tabular-nums text-muted">{text.period.replace("{period}", r.period)}</span>
                )}
              </span>
              {r.missing < 2 && (
                <span className="shrink-0 text-[11px] tabular-nums text-muted">
                  {text.total.replace("{n}", formatOneDecimal(r.total))}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <Cell label={text.om} basis={text.ttm} def={d.operating_margin} tip={text.tip}>
                {pct(r.operating_margin)}
              </Cell>
              <Cell label={text.roe} basis={text.ttm} def={d.roe} tip={text.tip}>
                {pct(r.roe)}
              </Cell>
              <Cell label={text.fpe} def={d.forward_pe} tip={text.tip}>
                {r.forward_pe === null ? "—" : `${formatOneDecimal(r.forward_pe)}`}
                {r.forward_pe !== null && <span className="ml-0.5 text-[11px] font-normal text-muted">{text.times}</span>}
              </Cell>
              <Cell label={text.peg} basis={text.ttm} def={d.peg} tip={text.tip}>
                {r.peg == null ? "—" : formatNumber2(r.peg)}
              </Cell>
              <Cell label={text.fcfm} basis={r.fcf_period ?? undefined} def={d.fcf_margin} tip={text.tip}>
                <span className={r.fcf_margin === null ? "text-muted" : r.fcf_margin < 0 ? "text-price-down" : ""}>
                  {pct(r.fcf_margin)}
                </span>
              </Cell>
              <Cell label={text.eps_yoy} basis={text.ttm} def={d.eps_ttm_yoy} tip={text.tip}>
                <span className={tone(r.eps_ttm_yoy ?? null)}>{signedPct(r.eps_ttm_yoy ?? null)}</span>
              </Cell>
              <Growth label={text.revenue} yoy={r.revenue_yoy} qoq={r.revenue_qoq} def={d.revenue_growth} text={text} />
              <Growth label={text.profit} yoy={r.profit_yoy} qoq={r.profit_qoq} def={d.profit_growth} text={text} />
            </div>
          </li>
        ))}
      </ol>
      {rows.length > limit && (
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          className="w-full rounded-xl bg-paper py-2.5 text-sm font-medium text-brand hover:bg-brand/10"
        >
          {all ? text.show_less : text.show_all.replace("{count}", rows.length.toLocaleString("zh-TW"))}
        </button>
      )}
    </div>
  );
}
