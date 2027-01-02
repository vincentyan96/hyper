"use client";

import Link from "next/link";

import SlideThumb from "@/components/SlideThumb";
import { useEffect, useState } from "react";

import { type AllocationRow, PROFILES, type Profile, cashFor, split } from "@/lib/allocation/allocation";
import { formatNumber } from "@/lib/format";
import type { FeeRules } from "@/lib/portfolio/fees";
import { type Quote, track } from "@/lib/portfolio/tracking";
import { useAllHoldings, useDiscount } from "@/lib/portfolio/useHoldings";

// Client part of "參考持股比例": the 持股追蹤 market value converted into the cash each profile's
// split pairs with at the current drawdown row, and the table of every row × profile.
// Only the conversion is shown, never an instruction to add or cut.

const pct0 = (v: number) => `${Math.round(v * 100)}%`;
const yuan = (v: number) => `${formatNumber(Math.round(v), 0)} 元`;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");
const PROFILE_KEY = "hyper:alloc-profile";
// TAIEX colours: red up, green down
const tone = (v: number) => (v > 0 ? "text-price-up" : v < 0 ? "text-price-down" : "text-price-flat");
const signedPct = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${(Math.abs(v) * 100).toFixed(1)}%`;

/** The TAIEX numbers the row is picked from, shown at the top (Vincent 2026-12-15, H3). */
export interface IndexBasis {
  close: number;
  /** the latest day's change, fraction */
  change_pct: number | null;
  /** fall from the one-year high close, fraction ≥ 0 */
  drawdown: number;
}

/** What 持股追蹤 values the holdings with: the same quotes, fee rules and close date. */
export interface HoldingsBasis {
  quotes: Record<string, Quote>;
  rules: FeeRules;
  /** close date shown in 持股追蹤, e.g. 2026/11/25 */
  asOf: string;
}

export default function AllocationView({
  rows,
  current,
  rangeLabels,
  text,
  basis,
  index,
}: {
  rows: AllocationRow[];
  current: number;
  rangeLabels: string[];
  text: Record<string, string>;
  basis: HoldingsBasis;
  index: IndexBasis;
}) {
  const [profile, setProfile] = useState<Profile>("balanced");
  useEffect(() => {
    try {
      const v = localStorage.getItem(PROFILE_KEY);
      if (v && (PROFILES as readonly string[]).includes(v)) setProfile(v as Profile);
    } catch {
      // storage blocked: default profile
    }
  }, []);
  const pick = (p: Profile) => {
    setProfile(p);
    try {
      localStorage.setItem(PROFILE_KEY, p);
    } catch {
      // storage blocked: the choice lasts for this visit
    }
  };
  const name = (p: Profile) => text[`home_alloc_profile_${p}`];
  const holdings = useAllHoldings();
  const discount = useDiscount(basis.rules.default_discount);
  // same number as 持股追蹤's 持股市值 (net of the sell commission and tax)
  const value = holdings ? (track(holdings, basis.quotes, { ...basis.rules, discount })?.value ?? 0) : null;

  const s = split(rows[current], profile);
  const cash = value ? cashFor(value, s) : null;
  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-3 rounded-xl bg-paper px-4 py-3">
        <span className="text-[13px] text-muted">{text.home_alloc_index}</span>
        <span className="text-right">
          <span className="block font-semibold tabular-nums text-ink">
            {formatNumber(index.close)}
            {index.change_pct !== null && (
              <span className={`ml-2 text-sm ${tone(index.change_pct)}`}>{signedPct(index.change_pct)}</span>
            )}
          </span>
          <span className={`block text-xs tabular-nums ${tone(-index.drawdown)}`}>
            {fill(text.home_alloc_index_dd, { dd: signedPct(-index.drawdown) })}
          </span>
        </span>
      </div>

      {value === null ? (
        <div className="h-32" aria-hidden="true" />
      ) : value > 0 ? (
        <div className="space-y-3" aria-live="polite">
          <div>
            <p className="text-[13px] text-muted">{text.home_alloc_value}</p>
            <p className="font-display text-[28px] font-semibold leading-tight tabular-nums text-ink">{yuan(value)}</p>
          </div>
          <div role="radiogroup" aria-label={text.home_alloc_profile_pick} className="relative grid grid-cols-3 gap-1 rounded-xl bg-ink/[0.05] p-1 dark:bg-white/[0.08]">
            <SlideThumb active={PROFILES.indexOf(profile)} className="rounded-lg bg-surface shadow-sm dark:bg-bar" />
            {PROFILES.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                data-seg
                aria-checked={p === profile}
                onClick={() => pick(p)}
                className={`relative z-[1] rounded-lg py-2 text-sm font-medium ${p === profile ? "bg-surface text-ink in-data-[thumb]:bg-transparent" : "text-ink-soft"}`}
              >
                {name(p)}
              </button>
            ))}
          </div>
          <div className="rounded-xl bg-paper p-4">
            <p className="text-[13px] text-muted">
              {fill(text.home_alloc_cash_for, { profile: name(profile) })}
            </p>
            <p className="mt-1 font-display text-[28px] font-semibold leading-tight tabular-nums text-ink">
              {cash === null ? "—" : yuan(cash)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-muted">
              {fill(text.home_alloc_profile_split, { tw: pct0(s.tw), cash: pct0(s.cash) })}
            </p>
          </div>
        </div>
      ) : (
        <Link href="/#tracking" className="block rounded-xl bg-paper p-4 text-sm text-ink-soft hover:text-ink">
          {text.home_alloc_no_holdings}
          <span className="mt-1 block text-brand">{text.home_alloc_no_holdings_link}</span>
        </Link>
      )}

      <details className="group space-y-2">
        <summary className="flex cursor-pointer list-none items-baseline justify-between text-[13px] text-muted [&::-webkit-details-marker]:hidden">
          <span>
            {text.home_alloc_table_title}
            <span aria-hidden="true" className="ml-1 inline-block transition-transform group-open:rotate-90">›</span>
          </span>
          <span className="text-xs">{text.home_alloc_table_unit}</span>
        </summary>
        <table className="w-full table-fixed border-collapse text-sm">
          <caption className="sr-only">{text.home_alloc_table_caption}</caption>
          <thead>
            <tr className="border-b border-rule text-xs text-muted">
              <th scope="col" className="w-[31%] py-2 pl-2 text-left font-normal">
                {text.home_alloc_table_head_dd}
              </th>
              {PROFILES.map((p) => (
                <th key={p} scope="col" className="py-2 text-center font-normal">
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
                        className={`py-2.5 text-center tabular-nums ${here ? "font-semibold text-ink" : "text-ink-soft"}`}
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
      </details>
    </div>
  );
}
