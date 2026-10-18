"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";

import LightMark from "@/components/LightMark";
import { formatNumber, formatPercent } from "@/lib/format";
import { allocationSlices } from "@/lib/portfolio/allocation";
import type { IndexEntry, Light } from "@/lib/types";

// Recharts loads only when there is something to chart; fixed-size placeholder avoids layout shift.
const AllocationPie = dynamic(() => import("@/components/AllocationPie"), {
  ssr: false,
  loading: () => <div className="mx-auto aspect-square w-full max-w-[15rem] rounded-full bg-rule/40" />,
});

/** A selectable holding: a stock from index.json or an ETF (no lights / valuation). */
export type Holdable = IndexEntry & { kind?: "stock" | "etf" };

// Holdings live only in this browser (localStorage). Every access is wrapped:
// storage can be blocked or empty, and the page must still work.
const STORAGE_KEY = "portfolio-v1";

interface Holding {
  code: string;
  shares: number;
}

function load(): Holding[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Holding[]) : [];
    return Array.isArray(parsed) ? parsed.filter((h) => typeof h.code === "string" && h.shares > 0) : [];
  } catch {
    return [];
  }
}

function save(holdings: Holding[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(holdings));
  } catch {
    // ignore: the list still works for this visit
  }
}

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));
}

interface Props {
  stocks: Holdable[];
  lightLabels: Record<Light, string>;
  zoneLabels: { low: string; mid: string; high: string };
  priceDate: string;
  text: Record<string, string>;
}

export default function PortfolioView({ stocks, lightLabels, zoneLabels, priceDate, text }: Props) {
  const [holdings, setHoldings] = useState<Holding[] | null>(null);
  const [code, setCode] = useState("");
  const [shares, setShares] = useState("");
  const [error, setError] = useState("");
  const [view, setView] = useState<"holding" | "industry">("holding");
  const listId = useId();
  const byCode = useMemo(() => new Map(stocks.map((s) => [s.code, s])), [stocks]);

  useEffect(() => setHoldings(load()), []);

  const update = (next: Holding[]) => {
    setHoldings(next);
    save(next);
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const input = code.trim();
    const match = byCode.get(input) ?? stocks.find((s) => s.name === input);
    const n = Math.floor(Number(shares));
    if (!match) return setError(fill(text.portfolio_unknown, { code: input }));
    if (!(n > 0)) return;
    const current = holdings ?? [];
    const existing = current.find((h) => h.code === match.code);
    update(existing ? current.map((h) => (h.code === match.code ? { ...h, shares: h.shares + n } : h)) : [...current, { code: match.code, shares: n }]);
    setCode("");
    setShares("");
    setError("");
  };

  const rows = (holdings ?? [])
    .map((h) => ({ h, s: byCode.get(h.code) }))
    .filter((x): x is { h: Holding; s: Holdable } => Boolean(x.s))
    .map(({ h, s }) => ({ h, s, value: h.shares * s.close }));
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  const income = rows.reduce((sum, r) => sum + r.value * (r.s.dividend_yield ?? 0), 0);
  const slices = allocationSlices(
    rows.map(({ s, value }) => (view === "holding" ? { key: s.code, label: s.name, value } : { key: s.industry, label: s.industry, value })),
    text.portfolio_other,
  );
  const lightCounts = rows.flatMap((r) => r.s.lights).reduce<Record<Light, number>>((acc, l) => ({ ...acc, [l]: acc[l] + 1 }), { green: 0, yellow: 0, red: 0, na: 0 });

  return (
    <div className="space-y-8">
      <form onSubmit={add} className="flex items-end gap-3">
        <label className="min-w-0 flex-1 space-y-1">
          <span className="block text-xs text-muted">{text.portfolio_code}</span>
          <input
            list={listId}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            className="h-9 w-full border-b border-ink bg-transparent py-1 text-lg text-ink outline-none"
          />
        </label>
        <label className="w-28 space-y-1">
          <span className="block text-xs text-muted">{text.portfolio_shares}</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={shares}
            onChange={(e) => setShares(e.target.value)}
            className="h-9 w-full border-b border-ink bg-transparent py-1 text-lg tabular-nums text-ink outline-none"
          />
        </label>
        <datalist id={listId}>
          {stocks.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </datalist>
        <button type="submit" className="bg-ink px-4 py-2 text-sm text-paper hover:bg-accent">
          {text.portfolio_add}
        </button>
      </form>
      {error && (
        <p role="alert" className="-mt-5 text-sm text-poor">
          {error}
        </p>
      )}

      {holdings === null ? null : rows.length === 0 ? (
        <p className="text-ink-soft">{text.portfolio_empty}</p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-4 border-y border-ink py-4">
            <div>
              <dt className="text-xs text-muted">{text.portfolio_value}</dt>
              <dd className="text-xl font-semibold tabular-nums text-ink">{formatNumber(total, 0)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{text.portfolio_yield}</dt>
              <dd className="text-xl font-semibold tabular-nums text-ink">{formatPercent(total > 0 ? income / total : null)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{text.portfolio_income}</dt>
              <dd className="text-xl font-semibold tabular-nums text-ink">{formatNumber(income, 0)}</dd>
            </div>
          </dl>
          <p className="-mt-4 flex items-center gap-3 text-sm text-ink-soft">
            <span className="text-xs text-muted">{text.portfolio_lights}</span>
            {(["green", "yellow", "red"] as const).map((l) => (
              <span key={l} className="inline-flex items-center gap-1 tabular-nums">
                <LightMark light={l} label={lightLabels[l]} size={10} /> {lightCounts[l]}
              </span>
            ))}
          </p>

          <section aria-labelledby="allocation" className="space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-ink pb-2">
              <h2 id="allocation" className="text-sm font-semibold tracking-wider text-ink">
                {text.portfolio_pie_title}
              </h2>
              <div className="flex border border-rule text-xs" role="group" aria-label={text.portfolio_pie_title}>
                {(["holding", "industry"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={`px-3 py-1 ${view === v ? "bg-ink text-paper" : "text-ink-soft hover:bg-surface"}`}
                  >
                    {v === "holding" ? text.portfolio_by_holding : text.portfolio_by_industry}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid items-center gap-6 sm:grid-cols-[15rem_1fr]">
              <AllocationPie slices={slices} total={total} centerLabel={text.portfolio_pie_center} />
              <table className="w-full text-sm">
                <tbody>
                  {slices.map((sl) => (
                    <tr key={sl.key} className="border-b border-rule last:border-b-0">
                      <td className="w-4 py-1.5 pr-2">
                        <span aria-hidden="true" className="block size-2.5 rounded-sm" style={{ background: sl.color }} />
                      </td>
                      <td className="py-1.5 text-ink-soft">{sl.label}</td>
                      <td className="py-1.5 text-right font-medium tabular-nums text-ink">{formatPercent(sl.share)}</td>
                      <td className="py-1.5 pl-3 text-right tabular-nums text-muted">{formatNumber(sl.value, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <ul>
            {rows.map(({ h, s, value }) => (
              <li key={h.code} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-b border-rule py-3">
                <Link href={s.kind === "etf" ? `/etf/${s.code}/` : `/stock/${s.code}/`} className="min-w-0 hover:text-accent">
                  <span className="mr-2 text-sm tabular-nums text-muted">{s.code}</span>
                  <span className="font-medium text-ink">{s.name}</span>
                </Link>
                <span className="text-right font-medium tabular-nums text-ink">{formatNumber(value, 0)}</span>
                <span className="flex items-center gap-3 text-xs text-muted">
                  <span className="tabular-nums">
                    {formatNumber(h.shares, 0)} 股 × {formatNumber(s.close)}
                  </span>
                  <span className="flex gap-1">
                    {s.lights.map((l, i) => (
                      <LightMark key={i} light={l} label={lightLabels[l]} size={9} />
                    ))}
                  </span>
                  {s.valuation && <span>{zoneLabels[s.valuation.zone]}</span>}
                  {s.dividend_yield !== null && <span className="tabular-nums">{formatPercent(s.dividend_yield)}</span>}
                </span>
                <button type="button" onClick={() => update((holdings ?? []).filter((x) => x.code !== h.code))} className="text-right text-xs text-muted hover:text-poor">
                  {text.portfolio_remove}
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">{fill(text.portfolio_price_date, { date: priceDate })}</p>
        </>
      )}
    </div>
  );
}
