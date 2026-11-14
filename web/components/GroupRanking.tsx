"use client";

import Link from "next/link";
import { useState } from "react";

import { formatOneDecimal, formatPercent } from "@/lib/format";
import type { RankedRow } from "@/lib/industry/groups";

export interface GroupRankingText {
  podium: string;
  total: string;
  om: string;
  revenue: string;
  profit: string;
  yoy: string;
  qoq: string;
  fpe: string;
  fcf: string;
  roe: string;
  times: string;
  yi: string;
  show_all: string;
  show_less: string;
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

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl bg-paper px-2.5 py-2">
      <dt className="truncate text-[11px] text-muted">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-semibold tabular-nums text-ink">{children}</dd>
    </div>
  );
}

function Growth({ label, yoy, qoq, text }: { label: string; yoy: number | null; qoq: number | null; text: GroupRankingText }) {
  return (
    <Cell label={label}>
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
          <h2 className="text-sm font-semibold text-ink">{text.podium}</h2>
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
              </span>
              {r.missing < 2 && (
                <span className="shrink-0 text-[11px] tabular-nums text-muted">
                  {text.total.replace("{n}", formatOneDecimal(r.total))}
                </span>
              )}
            </div>
            <dl className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              <Cell label={text.om}>{pct(r.operating_margin)}</Cell>
              <Cell label={text.roe}>{pct(r.roe)}</Cell>
              <Cell label={text.fpe}>
                {r.forward_pe === null ? "—" : `${formatOneDecimal(r.forward_pe)}`}
                {r.forward_pe !== null && <span className="ml-0.5 text-[11px] font-normal text-muted">{text.times}</span>}
              </Cell>
              <Cell label={text.fcf}>
                <span className={r.fcf === null ? "text-muted" : r.fcf < 0 ? "text-price-down" : ""}>
                  {r.fcf === null ? "—" : formatOneDecimal(r.fcf / 1e8)}
                </span>
                {r.fcf !== null && <span className="ml-0.5 text-[11px] font-normal text-muted">{text.yi}</span>}
              </Cell>
              <Growth label={text.revenue} yoy={r.revenue_yoy} qoq={r.revenue_qoq} text={text} />
              <Growth label={text.profit} yoy={r.profit_yoy} qoq={r.profit_qoq} text={text} />
            </dl>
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
