"use client";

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
}: {
  rows: AllocationRow[];
  current: number;
  rangeLabels: string[];
  text: Record<string, string>;
  basis: HoldingsBasis;
}) {
  const name = (p: Profile) => text[`home_alloc_profile_${p}`];
  const holdings = useAllHoldings();
  const discount = useDiscount(basis.rules.default_discount);
  // same number as 持股追蹤's 持股市值 (net of the sell commission and tax)
  const value = holdings ? (track(holdings, basis.quotes, { ...basis.rules, discount })?.value ?? 0) : null;

  return (
    <div className="space-y-4">
      {value === null ? (
        <div className="h-32" aria-hidden="true" />
      ) : value > 0 ? (
        <div className="space-y-3" aria-live="polite">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-[13px] text-muted">{text.home_alloc_value}</span>
            <span className="font-semibold tabular-nums text-ink">{yuan(value)}</span>
          </p>
          <div className="rounded-xl bg-paper p-4">
            <p className="text-[13px] text-muted">{text.home_alloc_cash_title}</p>
            <ul className="mt-1 divide-y divide-rule">
              {PROFILES.map((p) => {
                const s = split(rows[current], p);
                const cash = cashFor(value, s);
                return (
                  <li key={p} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">{name(p)}</span>
                      <span className="block text-xs tabular-nums text-muted">
                        {fill(text.home_alloc_profile_split, { tw: pct0(s.tw), cash: pct0(s.cash) })}
                      </span>
                    </span>
                    <span className="shrink-0 text-base font-semibold tabular-nums text-ink">
                      {cash === null ? "—" : yuan(cash)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          <p className="text-xs tabular-nums text-muted">{fill(text.home_alloc_basis, { date: basis.asOf })}</p>
        </div>
      ) : (
        <a href="#tracking" className="block rounded-xl bg-paper p-4 text-sm text-ink-soft hover:text-ink">
          {text.home_alloc_no_holdings}
          <span className="mt-1 block text-brand">{text.home_alloc_no_holdings_link}</span>
        </a>
      )}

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
      </div>
    </div>
  );
}
