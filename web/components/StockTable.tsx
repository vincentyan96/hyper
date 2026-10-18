"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";

import LightMark from "@/components/LightMark";
import type { IndexEntry, Light } from "@/lib/types";

interface Props {
  stocks: IndexEntry[];
  lightLabels: Record<Light, string>;
  text: {
    placeholder: string;
    label: string;
    empty: string;
    code: string;
    name: string;
    health: string;
    valuation: string;
    zones: { low: string; mid: string; high: string };
  };
}

// code | name | lights | valuation zone
const ROW_GRID = "grid grid-cols-[3.25rem_1fr_4.75rem_3.5rem] items-start gap-x-3";

function matches(stock: IndexEntry, q: string): number {
  if (!q) return 0;
  if (stock.code === q) return 0;
  if (stock.code.startsWith(q)) return 1;
  if (stock.name.startsWith(q)) return 2;
  if (stock.name.includes(q)) return 3;
  if (stock.industry.includes(q)) return 4;
  return -1;
}

export default function StockTable({ stocks, lightLabels, text }: Props) {
  const [query, setQuery] = useState("");
  const router = useRouter();
  const inputId = useId();
  const q = query.trim();

  const rows = useMemo(
    () =>
      stocks
        .map((s) => ({ s, rank: matches(s, q) }))
        .filter((x) => x.rank >= 0)
        .sort((a, b) => a.rank - b.rank || a.s.code.localeCompare(b.s.code))
        .map((x) => x.s),
    [q, stocks],
  );

  return (
    <div>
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
        <div className="flex items-center gap-3 border-b-2 border-ink pb-2">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" className="shrink-0 text-muted">
            <circle cx="8.5" cy="8.5" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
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
            className="w-full bg-transparent py-1 text-xl text-ink outline-none placeholder:text-muted"
          />
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="py-8 text-muted">{text.empty.replace("{query}", q)}</p>
      ) : (
        // Each row is one link laid out on a grid. (An overlay link inside a <table>
        // relies on position: relative on <tr>, which Safari ignores: every overlay
        // then covered the whole table and all clicks went to the last row.)
        <div className="mt-6">
          <div aria-hidden="true" className={`${ROW_GRID} border-b border-rule py-2 text-xs text-muted`}>
            <span>{text.code}</span>
            <span>{text.name}</span>
            <span>{text.health}</span>
            <span className="text-right">{text.valuation}</span>
          </div>
          <ul>
            {rows.map((s) => (
              <li key={s.code} className="border-b border-rule">
                <Link href={`/stock/${s.code}/`} className={`${ROW_GRID} group py-3 hover:bg-surface focus-visible:bg-surface focus-visible:outline-none`}>
                  <span className="text-sm tabular-nums text-muted">{s.code}</span>
                  <span className="min-w-0">
                    <span className="block font-medium text-ink group-hover:text-accent">{s.name}</span>
                    <span className="block text-xs text-muted">{s.industry}</span>
                  </span>
                  {s.lights.length > 0 ? (
                    <span className="flex gap-1.5 pt-1">
                      {s.lights.map((l, i) => (
                        <LightMark key={i} light={l} label={lightLabels[l]} size={10} />
                      ))}
                    </span>
                  ) : (
                    <span className="text-xs text-muted">—</span>
                  )}
                  <span className="text-right text-sm text-ink-soft">{s.valuation ? text.zones[s.valuation.zone] : "—"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
