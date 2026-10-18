"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";

import type { IndexEntry } from "@/lib/types";

interface Props {
  stocks: IndexEntry[];
  placeholder: string;
  label: string;
  emptyTemplate: string;
}

const MAX_RESULTS = 8;

function score(stock: IndexEntry, q: string): number {
  if (stock.code === q) return 0;
  if (stock.code.startsWith(q)) return 1;
  if (stock.name.startsWith(q)) return 2;
  if (stock.name.includes(q)) return 3;
  if (stock.industry.includes(q)) return 4;
  return -1;
}

export default function Search({ stocks, placeholder, label, emptyTemplate }: Props) {
  const [query, setQuery] = useState("");
  const router = useRouter();
  const listId = useId();
  const q = query.trim();

  const results = useMemo(() => {
    if (!q) return [];
    return stocks
      .map((s) => ({ s, rank: score(s, q) }))
      .filter((x) => x.rank >= 0)
      .sort((a, b) => a.rank - b.rank || a.s.code.localeCompare(b.s.code))
      .slice(0, MAX_RESULTS)
      .map((x) => x.s);
  }, [q, stocks]);

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (results[0]) router.push(`/stock/${results[0].code}/`);
      }}
    >
      <label htmlFor={`${listId}-input`} className="sr-only">
        {label}
      </label>
      <input
        id={`${listId}-input`}
        type="search"
        inputMode="search"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={placeholder}
        aria-controls={listId}
        className="w-full rounded-2xl border border-gray-300 bg-white px-4 py-3.5 text-lg text-gray-900 shadow-sm outline-none placeholder:text-gray-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/30"
      />
      <div id={listId} aria-live="polite" className="mt-2">
        {q && results.length === 0 && (
          <p className="rounded-xl bg-gray-50 px-4 py-3 text-gray-700">
            {emptyTemplate.replace("{query}", q).replace("{count}", String(stocks.length))}
          </p>
        )}
        {results.length > 0 && (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            {results.map((s) => (
              <li key={s.code}>
                <Link href={`/stock/${s.code}/`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-blue-50 focus:bg-blue-50 focus:outline-none">
                  <span className="flex items-baseline gap-2">
                    <span className="font-mono text-gray-500">{s.code}</span>
                    <span className="font-semibold text-gray-900">{s.name}</span>
                  </span>
                  <span className="text-sm text-gray-500">{s.industry}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </form>
  );
}
