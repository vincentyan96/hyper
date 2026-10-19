"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";

import LightMark from "@/components/LightMark";
import type { IndexEntry, Light } from "@/lib/types";

interface Props {
  stocks: IndexEntry[];
  lightLabels: Record<Light, string>;
  text: Record<string, string>;
  zones: { low: string; mid: string; high: string };
}

// code | name | lights | valuation zone
const ROW_GRID =
  "grid grid-cols-[3.25rem_1fr_6.5rem_3.75rem] items-start gap-x-3";
// order of the four lights: growth, quality, safety, stability
const SHORT = ["成", "質", "安", "穩"];

type Filter = "all" | "all_green" | "no_red" | "val_low";
type Sort = "code" | "greens" | "valuation" | "yield";

function matches(stock: IndexEntry, q: string): number {
  if (!q) return 0;
  if (stock.code === q) return 0;
  if (stock.code.startsWith(q)) return 1;
  if (stock.name.startsWith(q)) return 2;
  if (stock.name.includes(q)) return 3;
  if (stock.industry.includes(q)) return 4;
  return -1;
}

const greens = (s: IndexEntry) => s.lights.filter((l) => l === "green").length;

function summary(lights: Light[], text: Record<string, string>): string {
  const c = { green: 0, yellow: 0, red: 0 } as Record<string, number>;
  lights.forEach((l) => l in c && (c[l] += 1));
  return (["green", "yellow", "red"] as const)
    .filter((k) => c[k] > 0)
    .map((k) => `${c[k]}${text[`short_${k}`]}`)
    .join("");
}

export default function StockTable({
  stocks,
  lightLabels,
  text,
  zones,
}: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [industry, setIndustry] = useState("");
  const [sort, setSort] = useState<Sort>("code");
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
        (filter === "all_green" &&
          s.lights.length > 0 &&
          s.lights.every((l) => l === "green")) ||
        (filter === "no_red" &&
          s.lights.length > 0 &&
          !s.lights.includes("red")) ||
        (filter === "val_low" && s.valuation?.zone === "low")) &&
      (!industry || s.industry === industry);
    const by: Record<Sort, (a: IndexEntry, b: IndexEntry) => number> = {
      code: (a, b) => a.code.localeCompare(b.code),
      greens: (a, b) => greens(b) - greens(a) || a.code.localeCompare(b.code),
      valuation: (a, b) =>
        (a.valuation?.percentile ?? 2) - (b.valuation?.percentile ?? 2),
      yield: (a, b) => (b.dividend_yield ?? -1) - (a.dividend_yield ?? -1),
    };
    return stocks
      .map((s) => ({ s, rank: matches(s, q) }))
      .filter((x) => x.rank >= 0 && keep(x.s))
      .sort((a, b) => (q ? a.rank - b.rank : 0) || by[sort](a.s, b.s))
      .map((x) => x.s);
  }, [q, stocks, filter, industry, sort]);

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
        {(["all", "all_green", "no_red", "val_low"] as const).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={chip(filter === f)}
          >
            {text[`filter_${f}`]}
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
            {(["code", "greens", "valuation", "yield"] as const).map((k) => (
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

      {rows.length === 0 ? (
        <p className="py-8 text-muted">
          {(q ? text.empty : text.empty_filter).replace("{query}", q)}
        </p>
      ) : (
        // Each row is one link laid out on a grid. (An overlay link inside a <table>
        // relies on position: relative on <tr>, which Safari ignores: every overlay
        // then covered the whole table and all clicks went to the last row.)
        <div className="rounded-[1.375rem] bg-surface px-4 shadow-[0_1px_2px_rgb(20_23_31/0.04),0_12px_32px_-18px_rgb(20_23_31/0.22)]">
          <div
            aria-hidden="true"
            className={`${ROW_GRID} border-b border-rule py-2.5 text-xs text-muted`}
          >
            <span>{text.code}</span>
            <span>{text.name}</span>
            <span>{text.health}</span>
            <span className="text-right">{text.valuation}</span>
          </div>
          <ul>
            {rows.map((s) => (
              <li key={s.code} className="border-b border-rule last:border-b-0">
                <Link
                  href={`/stock/${s.code}/`}
                  className={`${ROW_GRID} group py-3 focus-visible:outline-none`}
                >
                  <span className="text-sm tabular-nums text-muted">
                    {s.code}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium text-ink group-hover:text-brand">
                      {s.name}
                    </span>
                    <span className="block text-xs text-muted">
                      {s.industry}
                    </span>
                  </span>
                  {s.lights.length > 0 ? (
                    <span className="space-y-0.5">
                      <span className="grid grid-cols-4 gap-1">
                        {s.lights.map((l, i) => (
                          <span
                            key={i}
                            className="flex flex-col items-center gap-0.5"
                          >
                            <LightMark
                              light={l}
                              label={`${SHORT[i]} ${lightLabels[l]}`}
                              size={11}
                            />
                            <span
                              aria-hidden="true"
                              className="text-[10px] leading-none text-muted"
                            >
                              {SHORT[i]}
                            </span>
                          </span>
                        ))}
                      </span>
                      <span className="block text-center text-[11px] font-medium text-ink-soft">
                        {summary(s.lights, text)}
                      </span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs text-muted">
                      <LightMark
                        light="na"
                        label={text.unsupported}
                        size={11}
                      />
                      {text.unsupported}
                    </span>
                  )}
                  <span className="text-right text-sm text-ink-soft">
                    {s.valuation ? zones[s.valuation.zone] : "—"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
