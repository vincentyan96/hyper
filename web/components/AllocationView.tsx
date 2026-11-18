"use client";

import { useEffect, useState } from "react";

import { type AllocationRow, PROFILES, type Profile, split } from "@/lib/allocation/allocation";

// Client part of "參考持股比例": the profile switch (kept in this browser), the split for the
// current drawdown row, and the table of every row × profile with the current row marked.
// Segments are told apart by labels and brand tone steps, not red/green (price colours).
const KEY = "hyper.alloc.profile";
const PARTS = [
  { key: "tw", tone: "bg-brand" },
  { key: "cash", tone: "bg-brand/30" },
] as const;

const pct0 = (v: number) => `${Math.round(v * 100)}%`;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

export default function AllocationView({
  rows,
  current,
  rangeLabels,
  text,
}: {
  rows: AllocationRow[];
  current: number;
  rangeLabels: string[];
  text: Record<string, string>;
}) {
  const [profile, setProfile] = useState<Profile>("balanced");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved && (PROFILES as readonly string[]).includes(saved)) setProfile(saved as Profile);
    } catch {}
  }, []);
  const choose = (p: Profile) => {
    setProfile(p);
    try {
      localStorage.setItem(KEY, p);
    } catch {}
  };
  const now = split(rows[current], profile);
  const name = (p: Profile) => text[`home_alloc_profile_${p}`];

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label={text.home_alloc_profile_label} className="grid grid-cols-3 gap-1 rounded-xl bg-paper p-1">
        {PROFILES.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={p === profile}
            onClick={() => choose(p)}
            className={`h-9 rounded-lg text-sm transition-colors ${p === profile ? "bg-surface font-semibold text-brand shadow-sm" : "text-ink-soft hover:text-ink"}`}
          >
            {name(p)}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        <p className="text-[13px] text-muted">{fill(text.home_alloc_split_title, { profile: name(profile) })}</p>
        <div className="flex h-3 overflow-hidden rounded-full bg-paper" aria-hidden="true">
          {PARTS.map((p) => (
            <span key={p.key} className={p.tone} style={{ width: `${now[p.key] * 100}%` }} />
          ))}
        </div>
        <ul className="divide-y divide-rule">
          {PARTS.map((p) => (
            <li key={p.key} className="flex items-center justify-between py-2.5 text-sm">
              <span className="flex items-center gap-2 text-ink">
                <span className={`h-2.5 w-2.5 rounded-full ${p.tone}`} aria-hidden="true" />
                {text[`home_alloc_${p.key}`]}
              </span>
              <span className="font-semibold tabular-nums text-ink">{pct0(now[p.key])}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <p className="flex items-baseline justify-between text-[13px] text-muted">
          <span>{text.home_alloc_table_title}</span>
          <span className="text-xs">{text.home_alloc_table_unit}</span>
        </p>
        <table className="w-full table-fixed border-collapse text-sm">
          <caption className="sr-only">{text.home_alloc_table_caption}</caption>
          <thead>
            <tr className="border-b border-rule text-xs text-muted">
              <th scope="col" className="w-[31%] py-2 pl-2 text-left font-normal">
                {text.home_alloc_table_head_dd}
              </th>
              {PROFILES.map((p) => (
                <th
                  key={p}
                  scope="col"
                  className={`py-2 text-center font-normal ${p === profile ? "font-semibold text-brand" : ""}`}
                >
                  {name(p)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const here = i === current;
              return (
                <tr
                  key={r.from}
                  aria-current={here ? "true" : undefined}
                  className={`border-b border-rule last:border-0 ${here ? "bg-brand/10" : ""}`}
                >
                  <th scope="row" className="py-2.5 pl-2 text-left font-normal">
                    <span className="block tabular-nums text-ink">{rangeLabels[i]}</span>
                    <span className="block text-xs text-muted">
                      {text[`home_alloc_row_${i}`]}
                      {here && <span className="ml-1 font-semibold text-brand">· {text.home_alloc_current}</span>}
                    </span>
                  </th>
                  {PROFILES.map((p) => {
                    const s = split(r, p);
                    return (
                      <td
                        key={p}
                        className={`py-2.5 text-center tabular-nums ${p === profile ? "font-semibold text-ink" : "text-ink-soft"}`}
                      >
                        {Math.round(s.tw * 100)}
                        <span className="text-muted"> / </span>
                        {Math.round(s.cash * 100)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
