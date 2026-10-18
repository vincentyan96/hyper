"use client";

import { useEffect, useMemo, useState } from "react";

import { backtest, type DcaParams, type DcaResult, type DcaSeries } from "@/lib/dca/backtest";
import { formatNumber, formatPercent } from "@/lib/format";

const BENCHMARK = "0050";
const YEAR_OPTIONS = [1, 3, 5];
const DAY_OPTIONS = [1, 6, 16, 26];

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));
}

async function loadSeries(code: string): Promise<DcaSeries> {
  const res = await fetch(`/data/dca/${code}.json`);
  if (!res.ok) throw new Error(`${code}: ${res.status}`);
  return res.json();
}

interface Props {
  code: string;
  name: string;
  text: Record<string, string>;
}

export default function DcaCalculator({ code, name, text }: Props) {
  const [series, setSeries] = useState<{ stock: DcaSeries; bench: DcaSeries } | null>(null);
  const [failed, setFailed] = useState(false);
  const [params, setParams] = useState<DcaParams>({ monthlyAmount: 5000, years: 5, day: 6, reinvest: true });

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadSeries(code), code === BENCHMARK ? null : loadSeries(BENCHMARK)])
      .then(([stock, bench]) => !cancelled && setSeries({ stock, bench: bench ?? stock }))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [code]);

  const results = useMemo(() => {
    if (!series || !(params.monthlyAmount > 0)) return null;
    const stock = backtest(series.stock, params);
    // compare over the same window as the stock (which may be shorter than requested)
    const benchParams = stock?.shortHistory ? { ...params, years: stock.years } : params;
    return { stock, bench: code === BENCHMARK ? null : backtest(series.bench, benchParams) };
  }, [series, params, code]);

  if (failed) return <p className="text-ink-soft">{text.dca_error}</p>;

  const set = <K extends keyof DcaParams>(key: K, value: DcaParams[K]) => setParams((p) => ({ ...p, [key]: value }));
  const columns: { label: string; r: DcaResult | null | undefined }[] = [{ label: `${name}`, r: results?.stock }];
  if (code !== BENCHMARK) columns.push({ label: BENCHMARK, r: results?.bench });

  const rows: { label: string; value: (r: DcaResult) => string }[] = [
    { label: text.dca_invested, value: (r) => formatNumber(r.invested, 0) },
    { label: text.dca_value, value: (r) => formatNumber(r.value, 0) },
    { label: text.dca_dividends, value: (r) => formatNumber(r.dividends, 0) },
    { label: text.dca_return, value: (r) => formatPercent(r.returnRate) },
    { label: text.dca_xirr, value: (r) => (r.xirr === null ? "—" : formatPercent(r.xirr)) },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
        <label className="space-y-1">
          <span className="block text-xs text-muted">{text.dca_amount}</span>
          <input
            type="number"
            inputMode="numeric"
            min={100}
            step={1000}
            value={params.monthlyAmount || ""}
            onChange={(e) => set("monthlyAmount", Number(e.target.value))}
            className="w-full border-b border-ink bg-transparent py-1 text-lg tabular-nums text-ink outline-none"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-muted">{text.dca_day}</span>
          <select
            value={params.day}
            onChange={(e) => set("day", Number(e.target.value))}
            className="w-full border-b border-ink bg-transparent py-1.5 text-ink outline-none"
          >
            {DAY_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {fill(text.dca_day_option, { day: d })}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="space-y-1">
          <legend className="text-xs text-muted">{text.dca_years}</legend>
          <div className="flex border border-rule">
            {YEAR_OPTIONS.map((y) => (
              <button
                key={y}
                type="button"
                aria-pressed={params.years === y}
                onClick={() => set("years", y)}
                className={`flex-1 py-1.5 ${params.years === y ? "bg-ink text-paper" : "text-ink-soft hover:bg-surface"}`}
              >
                {fill(text.dca_years_option, { years: y })}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex items-end gap-2 pb-1.5">
          <input type="checkbox" checked={params.reinvest} onChange={(e) => set("reinvest", e.target.checked)} className="size-4 accent-ink" />
          <span className="text-ink-soft">{text.dca_reinvest}</span>
        </label>
      </div>

      <table className="w-full text-sm" aria-busy={!results}>
        <thead>
          <tr className="border-b border-ink text-xs text-muted">
            <th scope="col" className="py-2 text-left font-normal" />
            {columns.map((c) => (
              <th key={c.label} scope="col" className="py-2 text-right font-normal">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.label} className="border-b border-rule last:border-b-0">
              <th scope="row" className="py-2 text-left font-normal text-muted">
                {row.label}
              </th>
              {columns.map((c) => (
                <td key={c.label} className={`py-2 text-right tabular-nums ${i >= 3 ? "font-semibold text-ink" : "text-ink-soft"}`}>
                  {c.r ? row.value(c.r) : text.dca_loading}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {results?.stock?.shortHistory && <p className="text-xs text-muted">{fill(text.dca_short, { years: results.stock.years })}</p>}
      <p className="text-xs leading-relaxed text-muted">{text.dca_note}</p>
    </div>
  );
}
