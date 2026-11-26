"use client";

import { useEffect, useState } from "react";

import {
  type AllocationRow,
  PROFILES,
  type Profile,
  cashPlan,
  split,
  validCash,
} from "@/lib/allocation/allocation";
import { formatNumber } from "@/lib/format";
import type { FeeRules } from "@/lib/portfolio/fees";
import { loadCash, saveCash } from "@/lib/portfolio/local";
import { type Quote, track } from "@/lib/portfolio/tracking";
import { useAllHoldings, useDiscount } from "@/lib/portfolio/useHoldings";

// Client part of "參考持股比例": the profile switch (kept in this browser), the split for the
// current drawdown row, and the table of every row × profile with the current row marked.
// Segments are told apart by labels and brand tone steps, not red/green (price colours).
const KEY = "hyper.alloc.profile";
const PARTS = [
  { key: "tw", tone: "bg-brand" },
  { key: "cash", tone: "bg-brand/30" },
] as const;

const pct0 = (v: number) => `${Math.round(v * 100)}%`;
const yuan = (v: number) => `${formatNumber(Math.round(v), 0)} 元`;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

/** What 持股追蹤 values the holdings with: the same quotes, fee rules and close date. */
export interface HoldingsBasis {
  quotes: Record<string, Quote>;
  rules: FeeRules;
  /** close date shown in 持股追蹤, e.g. 2026/11/25 */
  asOf: string;
}

function Bar({ label, parts }: { label: string; parts: { tw: number; cash: number } }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-14 shrink-0 text-xs text-muted">{label}</span>
      <div className="flex h-3 flex-1 overflow-hidden rounded-full bg-paper" aria-hidden="true">
        {PARTS.map((p) => (
          <span key={p.key} className={p.tone} style={{ width: `${parts[p.key] * 100}%` }} />
        ))}
      </div>
    </div>
  );
}

/** Typed cash (yuan, ≥ 0), kept in this browser. undefined until typed. */
function useCash(): [number | undefined, string, (raw: string) => void] {
  const [raw, setRaw] = useState("");
  const [cash, setCash] = useState<number | undefined>(undefined);
  useEffect(() => {
    const saved = loadCash();
    if (saved !== undefined) {
      setCash(saved);
      setRaw(formatNumber(saved, 0));
    }
  }, []);
  const change = (next: string) => {
    // digits and grouping commas only: no minus sign, no decimals
    const clean = next.replace(/[^\d,]/g, "");
    setRaw(clean);
    const v = clean.replaceAll(",", "") === "" ? undefined : validCash(clean);
    setCash(v);
    saveCash(v);
  };
  return [cash, raw, change];
}

export default function AllocationView({
  rows,
  current,
  rangeLabels,
  text,
  basis,
}: {
  rows: AllocationRow[];
  current: number;
  rangeLabels: string[];
  text: Record<string, string>;
  /** given on the home page: links the split to the 持股追蹤 holdings and a cash amount */
  basis?: HoldingsBasis;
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
  const holdings = useAllHoldings();
  const discount = useDiscount(basis?.rules.default_discount ?? 0.6);
  const [cash, cashRaw, setCash] = useCash();
  // same market value as 持股追蹤's 持股市值 (net of the sell commission and tax)
  const value =
    basis && holdings
      ? (track(holdings, basis.quotes, { ...basis.rules, discount })?.value ?? 0)
      : null;
  const plan = value !== null && value > 0 ? cashPlan(value, cash ?? 0, now) : null;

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

      {basis && (
        <label className="flex items-center gap-3 rounded-xl bg-paper px-4 py-3">
          <span className="shrink-0 text-sm text-ink">{text.home_alloc_cash_label}</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={cashRaw}
            placeholder="0"
            onChange={(e) => setCash(e.target.value)}
            onBlur={() => cash !== undefined && setCash(formatNumber(cash, 0))}
            className="h-9 min-w-0 flex-1 rounded-lg border border-rule bg-surface px-3 text-right text-base tabular-nums text-ink"
          />
          <span className="shrink-0 text-sm text-muted">{text.home_alloc_cash_unit}</span>
        </label>
      )}

      <div className="space-y-3">
        <p className="text-[13px] text-muted">{fill(text.home_alloc_split_title, { profile: name(profile) })}</p>
        {plan?.actual ? (
          <div className="space-y-2">
            <Bar label={text.home_alloc_bar_ref} parts={now} />
            <Bar label={text.home_alloc_bar_you} parts={plan.actual} />
          </div>
        ) : (
          <div className="flex h-3 overflow-hidden rounded-full bg-paper" aria-hidden="true">
            {PARTS.map((p) => (
              <span key={p.key} className={p.tone} style={{ width: `${now[p.key] * 100}%` }} />
            ))}
          </div>
        )}
        <ul className="divide-y divide-rule">
          {plan?.actual && (
            <li className="flex items-center justify-end gap-4 pb-1 text-xs text-muted">
              <span className="w-12 text-right">{text.home_alloc_bar_ref}</span>
              <span className="w-12 text-right">{text.home_alloc_bar_you}</span>
            </li>
          )}
          {PARTS.map((p) => (
            <li key={p.key} className="flex items-center justify-between py-2.5 text-sm">
              <span className="flex items-center gap-2 text-ink">
                <span className={`h-2.5 w-2.5 rounded-full ${p.tone}`} aria-hidden="true" />
                {text[`home_alloc_${p.key}`]}
              </span>
              <span className="flex gap-4">
                <span className="w-12 text-right font-semibold tabular-nums text-ink">{pct0(now[p.key])}</span>
                {plan?.actual && (
                  <span className="w-12 text-right tabular-nums text-ink-soft">{pct0(plan.actual[p.key])}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
        {basis &&
          (plan ? (
            <div className="space-y-1.5 rounded-xl bg-paper p-4 text-sm" aria-live="polite">
              <p className="flex items-baseline justify-between gap-3">
                <span className="text-muted">{text.home_alloc_value}</span>
                <span className="tabular-nums text-ink">{yuan(value!)}</span>
              </p>
              <p className="flex items-baseline justify-between gap-3">
                <span className="text-muted">{text.home_alloc_target}</span>
                <span className="font-semibold tabular-nums text-ink">
                  {plan.target === null ? "—" : yuan(plan.target)}
                </span>
              </p>
              {plan.gap !== null && (
                <p className="pt-1 font-semibold text-brand">
                  {plan.gap < 0
                    ? fill(text.home_alloc_gap_short, { gap: yuan(-plan.gap) })
                    : plan.gap > 0
                      ? fill(text.home_alloc_gap_over, { gap: yuan(plan.gap) })
                      : text.home_alloc_gap_even}
                </p>
              )}
              <p className="pt-1 text-xs tabular-nums text-muted">
                {fill(text.home_alloc_basis, {
                  date: basis.asOf,
                  value: yuan(value!),
                  cash: pct0(now.cash),
                  tw: pct0(now.tw),
                })}
              </p>
            </div>
          ) : (
            holdings !== null && (
              <a href="#tracking" className="block rounded-xl bg-paper p-4 text-sm text-ink-soft hover:text-ink">
                {text.home_alloc_no_holdings}
              </a>
            )
          ))}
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
