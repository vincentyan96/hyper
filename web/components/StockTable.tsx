"use client";

import Link from "next/link";

import StockLogo from "@/components/StockLogo";
import { GLASS } from "@/lib/glass";
import { formatOneDecimal, formatPercent, formatPrice, formatSigned, formatSignedPercent } from "@/lib/format";
import { loadWatchlist, onWatchlistChange } from "@/lib/watchlist/store";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";

import type { IndexEntry } from "@/lib/types";

interface Props {
  stocks: IndexEntry[];
  text: Record<string, string>;
  zones: { low: string; mid: string; high: string };
}

// logo | name | close and change | dividend yield (sm up) | valuation zone
const ROW_GRID =
  "grid grid-cols-[2.25rem_1fr_4.5rem_4rem] sm:grid-cols-[2.25rem_1fr_5rem_4.5rem_4.5rem] items-center gap-x-3";

type Filter = "all" | "watch" | "val_low" | "val_high";
type Horizon = "day" | "short" | "long";
const HORIZONS: Horizon[] = ["day", "short", "long"];

/** The facts shown under a watched stock for one horizon: [copy key, value] pairs. */
function horizonFacts(s: IndexEntry, h: Horizon, zones: Props["zones"]): [string, string][] {
  const g = s.signals;
  const out: [string, string | null][] =
    h === "day"
      ? [
          ["hz_amplitude", g?.amplitude != null ? formatPercent(g.amplitude) : null],
          ["hz_volume_ratio", g?.volume_ratio != null ? formatOneDecimal(g.volume_ratio) : null],
          ["hz_day_change", s.change_pct != null ? formatSignedPercent(s.change_pct) : null],
        ]
      : h === "short"
        ? [
            ["hz_ret5", g?.ret?.["5"] != null ? formatSignedPercent(g.ret["5"]) : null],
            ["hz_ma20", g?.ma20_gap != null ? formatSignedPercent(g.ma20_gap) : null],
            ["hz_foreign5", g?.foreign_5d != null ? formatSigned(g.foreign_5d) : null],
            ["hz_margin5", g?.margin_5d != null ? formatSigned(g.margin_5d) : null],
          ]
        : [
            ["hz_ret250", g?.ret?.["250"] != null ? formatSignedPercent(g.ret["250"]) : null],
            ["hz_ma60", g?.ma60_gap != null ? formatSignedPercent(g.ma60_gap) : null],
            ["hz_valuation", s.valuation ? zones[s.valuation.zone] : null],
            ["hz_yield", s.dividend_yield !== null ? formatPercent(s.dividend_yield) : null],
          ];
  return out.filter((f): f is [string, string] => f[1] !== null);
}
type Sort = "code" | "valuation" | "yield";

function matches(stock: IndexEntry, q: string): number {
  if (!q) return 0;
  if (stock.code === q) return 0;
  if (stock.code.startsWith(q)) return 1;
  if (stock.name.startsWith(q)) return 2;
  if (stock.name.includes(q)) return 3;
  if (stock.industry.includes(q)) return 4;
  return -1;
}


export default function StockTable({ stocks, text, zones }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [industry, setIndustry] = useState("");
  const [sort, setSort] = useState<Sort>("code");
  const [watch, setWatch] = useState<string[]>([]);
  const [horizon, setHorizon] = useState<Horizon>("short");
  useEffect(() => {
    const sync = () => setWatch(loadWatchlist());
    sync();
    return onWatchlistChange(sync);
  }, []);
  const router = useRouter();
  const inputId = useId();
  const q = query.trim();
  const industries = useMemo(
    () => [...new Set(stocks.map((s) => s.industry))].sort(),
    [stocks],
  );

  const rows = useMemo(() => {
    const keep = (s: IndexEntry) =>
      (filter === "all" ||
        (filter === "watch" && watch.includes(s.code)) ||
        (filter === "val_low" && s.valuation?.zone === "low") ||
        (filter === "val_high" && s.valuation?.zone === "high")) &&
      (!industry || s.industry === industry);
    const by: Record<Sort, (a: IndexEntry, b: IndexEntry) => number> = {
      code: (a, b) => a.code.localeCompare(b.code),
      valuation: (a, b) =>
        (a.valuation?.percentile ?? 2) - (b.valuation?.percentile ?? 2),
      yield: (a, b) => (b.dividend_yield ?? -1) - (a.dividend_yield ?? -1),
    };
    return stocks
      .map((s) => ({ s, rank: matches(s, q) }))
      .filter((x) => x.rank >= 0 && keep(x.s))
      .sort((a, b) => (q ? a.rank - b.rank : 0) || by[sort](a.s, b.s))
      .map((x) => x.s);
  }, [q, stocks, filter, industry, sort, watch]);

  const chip = (active: boolean) =>
    `whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition-colors ${active ? "bg-navy text-white" : "bg-surface text-ink-soft shadow-sm hover:text-ink"}`;

  return (
    <div className="space-y-4">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q && rows[0]) router.push(`/stock/${rows[0].code}/`);
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          {text.label}
        </label>
        <div className="flex items-center gap-3 rounded-2xl bg-surface px-4 shadow-sm focus-within:ring-4 focus-within:ring-brand/10">
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 20 20"
            className="shrink-0 text-muted"
          >
            <circle
              cx="8.5"
              cy="8.5"
              r="6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path d="M13 13l5 5" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          <input
            id={inputId}
            type="search"
            inputMode="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={text.placeholder}
            className="h-12 w-full bg-transparent text-lg text-ink outline-none placeholder:text-muted"
          />
        </div>
      </form>

      <div
        className="flex gap-2 overflow-x-auto pb-1"
        role="group"
        aria-label={text.filter_label}
      >
        {(["all", "watch", "val_low", "val_high"] as const).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={chip(filter === f)}
          >
            {text[`filter_${f}`].replace("{count}", String(watch.length))}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        <label className="flex items-center gap-2 text-ink-soft">
          {text.filter_industry}
          <select
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            className="rounded-lg bg-surface px-2 py-1 text-ink shadow-sm"
          >
            <option value="">{text.filter_industry_all}</option>
            {industries.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-ink-soft">
          {text.sort_label}
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="rounded-lg bg-surface px-2 py-1 text-ink shadow-sm"
          >
            {(["code", "valuation", "yield"] as const).map((k) => (
              <option key={k} value={k}>
                {text[`sort_${k}`]}
              </option>
            ))}
          </select>
        </label>
        <span className="self-center text-xs text-muted">
          {text.count.replace("{count}", String(rows.length))}
        </span>
      </div>

      {filter === "watch" && (
        <div className="space-y-3">
          <div role="radiogroup" aria-label={text.horizon_label} className="grid grid-cols-3 gap-2">
            {HORIZONS.map((h) => (
              <button
                key={h}
                type="button"
                role="radio"
                aria-checked={horizon === h}
                onClick={() => setHorizon(h)}
                className={`rounded-xl border px-3 py-2.5 text-sm transition-colors ${horizon === h ? "border-stock bg-stock/10 font-semibold text-stock" : "border-rule bg-surface text-ink-soft hover:text-ink"}`}
              >
                {text[`horizon_${h}`]}
              </button>
            ))}
          </div>
          <div className={`${GLASS} space-y-2 p-4`}>
            <p className="font-semibold text-ink">{text[`horizon_${horizon}_title`]}</p>
            <p className="text-sm text-ink-soft">{text[`horizon_${horizon}_scope`]}</p>
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-ink-soft">
              {text[`horizon_${horizon}_points`].split("|").map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <p className="text-xs leading-relaxed text-muted">{text.horizon_note}</p>
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="py-8 text-muted">
          {(q ? text.empty : filter === "watch" ? text.empty_watch : text.empty_filter).replace("{query}", q)}
        </p>
      ) : (
        // Each row is one link laid out on a grid. (An overlay link inside a <table>
        // relies on position: relative on <tr>, which Safari ignores: every overlay
        // then covered the whole table and all clicks went to the last row.)
        <div className={`${GLASS} px-4`}>
          <div
            aria-hidden="true"
            className={`${ROW_GRID} border-b border-rule py-2.5 text-xs text-muted`}
          >
            <span />
            <span>{text.name}</span>
            <span className="text-right">{text.price_col}</span>
            <span className="hidden text-right sm:block">{text.yield_col}</span>
            <span className="text-right">{text.valuation}</span>
          </div>
          <ul>
            {rows.map((s) => (
              <li key={s.code} className="border-b border-rule last:border-b-0">
                <Link
                  href={`/stock/${s.code}/`}
                  className={`${ROW_GRID} group py-3 focus-visible:outline-none`}
                >
                  <StockLogo code={s.code} name={s.name} logo={s.logo} abbr={s.abbr} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink group-hover:text-brand">
                      {s.name}
                    </span>
                    <span className="block truncate text-xs tabular-nums text-muted">
                      {s.code} · {s.industry}
                    </span>
                  </span>
                  <span className="text-right tabular-nums">
                    <span className="block text-sm text-ink">{formatPrice(s.close)}</span>
                    {s.change_pct != null && (
                      <span
                        className={`block text-xs ${s.change_pct > 0 ? "text-price-up" : s.change_pct < 0 ? "text-price-down" : "text-price-flat"}`}
                      >
                        {s.change_pct > 0 ? "▲" : s.change_pct < 0 ? "▼" : ""}
                        {formatPercent(Math.abs(s.change_pct))}
                      </span>
                    )}
                  </span>
                  <span className="hidden text-right text-sm tabular-nums text-ink-soft sm:block">
                    {s.dividend_yield !== null ? `${(s.dividend_yield * 100).toFixed(1)}%` : "—"}
                  </span>
                  <span className="text-right text-sm text-ink-soft">
                    {s.valuation ? zones[s.valuation.zone] : "—"}
                  </span>
                </Link>
                {filter === "watch" && (
                  <p className="-mt-1 flex flex-wrap gap-x-3 gap-y-0.5 pb-3 pl-[3rem] text-xs tabular-nums text-ink-soft">
                    {horizonFacts(s, horizon, zones).map(([k, v]) => (
                      <span key={k}>{text[k].replace("{v}", v)}</span>
                    ))}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
