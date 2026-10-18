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
        <table className="mt-6 w-full text-left">
          <thead>
            <tr className="border-b border-rule text-xs text-muted">
              <th scope="col" className="py-2 pr-3 font-normal">{text.code}</th>
              <th scope="col" className="py-2 pr-3 font-normal">{text.name}</th>
              <th scope="col" className="py-2 pr-3 font-normal">{text.health}</th>
              <th scope="col" className="py-2 text-right font-normal">{text.valuation}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.code} className="relative border-b border-rule hover:bg-surface">
                <td className="py-3 pr-3 align-top text-sm tabular-nums text-muted">{s.code}</td>
                <td className="py-3 pr-3 align-top">
                  <Link href={`/stock/${s.code}/`} className="font-medium text-ink after:absolute after:inset-0 hover:text-accent">
                    {s.name}
                  </Link>
                  <div className="text-xs text-muted">{s.industry}</div>
                </td>
                <td className="py-3 pr-3 align-top">
                  {s.lights.length > 0 ? (
                    <span className="flex gap-1.5 pt-1">
                      {s.lights.map((l, i) => (
                        <LightMark key={i} light={l} label={lightLabels[l]} size={10} />
                      ))}
                    </span>
                  ) : (
                    <span className="text-xs text-muted">—</span>
                  )}
                </td>
                <td className="py-3 text-right align-top text-sm text-ink-soft">
                  {s.valuation ? text.zones[s.valuation.zone] : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
