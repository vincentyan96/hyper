"use client";

import Link from "next/link";
import { useId, useState } from "react";

export interface SearchItem {
  code: string;
  name: string;
  href: string;
  tag: string; // industry, or "ETF"
}

const MAX_RESULTS = 8;

// Search box on the home page: code or name, results link straight to the stock / ETF page.
export default function HomeSearch({
  items,
  placeholder,
  label,
  empty,
}: {
  items: SearchItem[];
  placeholder: string;
  label: string;
  empty: string;
}) {
  const [q, setQ] = useState("");
  const id = useId();
  const query = q.trim().toLowerCase();
  const hits = query
    ? items
        .filter(
          (s) =>
            s.code.toLowerCase().startsWith(query) ||
            s.name.toLowerCase().includes(query),
        )
        .slice(0, MAX_RESULTS)
    : [];
  return (
    <div role="search" className="not-hero relative">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="flex items-center gap-3 rounded-2xl border border-rule bg-surface px-4 shadow-[0_1px_2px_rgb(16_24_40/0.04)] focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="shrink-0 text-muted"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          id={id}
          type="search"
          inputMode="search"
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          className="h-14 w-full bg-transparent text-lg text-ink outline-none placeholder:text-muted"
        />
      </div>
      {query && (
        <ul className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-rule bg-surface shadow-lg">
          {hits.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted">
              {empty.replace("{query}", q.trim())}
            </li>
          ) : (
            hits.map((s) => (
              <li key={s.href} className="border-b border-rule last:border-b-0">
                <Link
                  href={s.href}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-paper"
                >
                  <span className="w-14 text-sm tabular-nums text-muted">
                    {s.code}
                  </span>
                  <span className="flex-1 font-medium text-ink">{s.name}</span>
                  <span className="text-xs text-muted">{s.tag}</span>
                </Link>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
