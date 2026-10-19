"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

import {
  backtest,
  DEFAULT_FEE,
  projection,
  startSpread,
  type DcaParams,
  type DcaResult,
  type DcaSeries,
  type FeeSettings,
} from "@/lib/dca/backtest";
import { formatNumber, formatPercent } from "@/lib/format";
import { THEME } from "@/lib/theme";

// Recharts loads after the numbers; fixed-height placeholder avoids layout shift.
const DcaChart = dynamic(() => import("@/components/DcaChart"), { ssr: false, loading: () => <div className="h-60 w-full bg-rule/40 sm:h-72" /> });

const DEFAULT_COMPARE = "0050";
const YEAR_OPTIONS = [1, 3, 5];
const DAY_OPTIONS = [1, 6, 16, 26];
const SPREAD_HORIZONS = [1, 3];
const PROJECTION_YEARS = [10, 20, 30];
const DEFAULT_RATES = [0.03, 0.05, 0.07];
const COLORS = { invested: THEME.neutral, stock: THEME.brand, compare: THEME.etf, rates: [THEME.neutral, THEME.stock, THEME.brand] };
// the discount set on the portfolio page, if any (localStorage key from PortfolioView)
const PORTFOLIO_FEE_KEY = "portfolio-fee-settings";

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));
}

async function loadJson<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

const signed = (v: number) => `${v > 0 ? "+" : ""}${formatPercent(v)}`;
const inputCls = "w-full border-b border-ink bg-transparent py-1 text-lg tabular-nums text-ink outline-none";

interface Props {
  code: string;
  name: string;
  text: Record<string, string>;
}

export default function DcaCalculator({ code, name, text }: Props) {
  const [tab, setTab] = useState<"backtest" | "projection">("backtest");
  const [stock, setStock] = useState<DcaSeries | null>(null);
  const [compareCode, setCompareCode] = useState(code === DEFAULT_COMPARE ? "" : DEFAULT_COMPARE);
  const [compare, setCompare] = useState<DcaSeries | null>(null);
  const [etfs, setEtfs] = useState<{ code: string; name: string }[]>([]);
  const [failed, setFailed] = useState(false);
  const [params, setParams] = useState<DcaParams>({ monthlyAmount: 5000, years: 5, day: 6, reinvest: true, fee: DEFAULT_FEE });
  const [discountText, setDiscountText] = useState("10");
  const [minFeeText, setMinFeeText] = useState(String(DEFAULT_FEE.minFee));
  const [projYears, setProjYears] = useState(20);
  const [rateTexts, setRateTexts] = useState(DEFAULT_RATES.map((r) => String(r * 100)));

  useEffect(() => {
    let cancelled = false;
    loadJson<DcaSeries>(`/data/dca/${code}.json`).then((s) => !cancelled && setStock(s)).catch(() => !cancelled && setFailed(true));
    loadJson<{ etfs: { code: string; name: string }[] }>("/data/etfs.json").then((d) => !cancelled && setEtfs(d.etfs)).catch(() => {});
    try {
      const saved = JSON.parse(localStorage.getItem(PORTFOLIO_FEE_KEY) ?? "null") as FeeSettings | null;
      if (saved && saved.discount > 0 && saved.discount <= 1) {
        setParams((p) => ({ ...p, fee: { ...(p.fee ?? DEFAULT_FEE), discount: saved.discount } }));
        setDiscountText(String(Math.round(saved.discount * 1000) / 100));
      }
    } catch {
      // storage blocked: keep the default (no discount)
    }
    return () => {
      cancelled = true;
    };
  }, [code]);

  useEffect(() => {
    let cancelled = false;
    setCompare(null);
    if (compareCode) loadJson<DcaSeries>(`/data/dca/${compareCode}.json`).then((s) => !cancelled && setCompare(s)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [compareCode]);

  const results = useMemo(() => {
    if (!stock || !(params.monthlyAmount > 0)) return null;
    const reinvest = backtest(stock, { ...params, reinvest: true });
    const cash = backtest(stock, { ...params, reinvest: false });
    // compare over the same window as the stock (which may be shorter than requested)
    const cmpParams = { ...params, reinvest: true, years: reinvest?.shortHistory ? reinvest.years : params.years };
    const cmp = compare ? backtest(compare, cmpParams) : null;
    const spreads = SPREAD_HORIZONS.map((h) => startSpread(stock, { ...params, reinvest: true }, h));
    return { reinvest, cash, cmp, spreads };
  }, [stock, compare, params]);

  if (failed) return <p className="text-ink-soft">{text.dca_error}</p>;

  const set = <K extends keyof DcaParams>(key: K, value: DcaParams[K]) => setParams((p) => ({ ...p, [key]: value }));
  const setFee = (fee: Partial<FeeSettings>) => {
    const next = { ...(params.fee ?? DEFAULT_FEE), ...fee };
    if (next.discount > 0 && next.discount <= 1 && next.minFee >= 0 && Number.isInteger(next.minFee)) set("fee", next);
  };
  const compareName = etfs.find((e) => e.code === compareCode)?.name ?? compareCode;

  return (
    <div className="space-y-6">
      <div className="flex border border-rule text-sm" role="tablist">
        {(["backtest", "projection"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={tab === v}
            onClick={() => setTab(v)}
            className={`flex-1 py-2 ${tab === v ? "bg-ink text-paper" : "text-ink-soft hover:bg-surface"}`}
          >
            {v === "backtest" ? text.dca_tab_backtest : text.dca_tab_projection}
          </button>
        ))}
      </div>

      <label className="block max-w-[12rem] space-y-1 text-sm">
        <span className="block text-xs text-muted">{text.dca_amount}</span>
        <input
          type="number"
          inputMode="numeric"
          min={100}
          step={1000}
          value={params.monthlyAmount || ""}
          onChange={(e) => set("monthlyAmount", Number(e.target.value))}
          className={inputCls}
        />
      </label>

      {tab === "backtest" ? (
        <BacktestView
          {...{ text, name, params, set, setFee, discountText, setDiscountText, minFeeText, setMinFeeText, results, compareCode, setCompareCode, compareName, etfs, code }}
        />
      ) : (
        <ProjectionView {...{ text, monthly: params.monthlyAmount, projYears, setProjYears, rateTexts, setRateTexts }} />
      )}
    </div>
  );
}

interface BacktestProps {
  text: Record<string, string>;
  name: string;
  code: string;
  params: DcaParams;
  set: <K extends keyof DcaParams>(key: K, value: DcaParams[K]) => void;
  setFee: (fee: Partial<FeeSettings>) => void;
  discountText: string;
  setDiscountText: (v: string) => void;
  minFeeText: string;
  setMinFeeText: (v: string) => void;
  results: {
    reinvest: DcaResult | null;
    cash: DcaResult | null;
    cmp: DcaResult | null;
    spreads: (ReturnType<typeof startSpread>)[];
  } | null;
  compareCode: string;
  setCompareCode: (v: string) => void;
  compareName: string;
  etfs: { code: string; name: string }[];
}

function BacktestView(p: BacktestProps) {
  const { text, results } = p;
  const r = results?.reinvest;
  const columns: { label: string; r: DcaResult | null | undefined }[] = [
    { label: fill(text.dca_reinvest_col, { name: p.name }), r },
    { label: fill(text.dca_cash_col, { name: p.name }), r: results?.cash },
  ];
  if (p.compareCode) columns.push({ label: fill(text.dca_reinvest_col, { name: p.compareName }), r: results?.cmp });
  const rows: { label: string; value: (x: DcaResult) => string; strong?: boolean }[] = [
    { label: text.dca_invested, value: (x) => formatNumber(x.invested, 0) },
    { label: text.dca_value, value: (x) => formatNumber(x.value, 0) },
    { label: text.dca_dividends, value: (x) => formatNumber(x.dividends, 0) },
    { label: text.dca_fees, value: (x) => formatNumber(x.fees, 0) },
    { label: text.dca_return, value: (x) => formatPercent(x.returnRate), strong: true },
    { label: text.dca_xirr, value: (x) => (x.xirr === null ? "—" : formatPercent(x.xirr)), strong: true },
    { label: text.dca_worst, value: (x) => (x.worst ? formatPercent(x.worst.loss) : "—") },
    { label: text.dca_below, value: (x) => formatNumber(x.monthsBelowCost, 0) },
  ];

  // chart: one row per purchase date of the stock; the comparison's value on the same dates
  const cmpByDate = new Map((results?.cmp?.timeline ?? []).map((t) => [t.date, t.value]));
  const chart = (r?.timeline ?? []).map((t) => ({ date: t.date, invested: t.invested, stock: Math.round(t.value), ...(cmpByDate.has(t.date) ? { compare: Math.round(cmpByDate.get(t.date)!) } : {}) }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
        <label className="space-y-1">
          <span className="block text-xs text-muted">{text.dca_day}</span>
          <select value={p.params.day} onChange={(e) => p.set("day", Number(e.target.value))} className="w-full border-b border-ink bg-transparent py-1.5 text-ink outline-none">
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
                aria-pressed={p.params.years === y}
                onClick={() => p.set("years", y)}
                className={`flex-1 py-1.5 ${p.params.years === y ? "bg-ink text-paper" : "text-ink-soft hover:bg-surface"}`}
              >
                {fill(text.dca_years_option, { years: y })}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="space-y-1">
          <span className="block text-xs text-muted">{text.dca_compare}</span>
          <select value={p.compareCode} onChange={(e) => p.setCompareCode(e.target.value)} className="w-full border-b border-ink bg-transparent py-1.5 text-ink outline-none">
            <option value="">{text.dca_compare_none}</option>
            {p.etfs
              .filter((e) => e.code !== p.code)
              .map((e) => (
                <option key={e.code} value={e.code}>
                  {e.code} {e.name}
                </option>
              ))}
          </select>
        </label>
        <fieldset className="space-y-1">
          <legend className="text-xs text-muted">{text.dca_fee}</legend>
          <div className="flex items-center gap-1.5 py-1 text-ink-soft">
            <input
              type="number"
              inputMode="decimal"
              min={0.1}
              max={10}
              step="any"
              aria-label={`${text.dca_fee}（${text.dca_fee_unit}）`}
              value={p.discountText}
              onChange={(e) => {
                p.setDiscountText(e.target.value);
                p.setFee({ discount: Number(e.target.value) / 10 });
              }}
              className="w-12 border-b border-rule bg-transparent text-right tabular-nums text-ink outline-none"
            />
            <span>{text.dca_fee_unit}</span>
            <span className="ml-2 text-xs text-muted">{text.dca_min_fee}</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              aria-label={`${text.dca_min_fee}（${text.dca_min_fee_unit}）`}
              value={p.minFeeText}
              onChange={(e) => {
                p.setMinFeeText(e.target.value);
                if (e.target.value.trim() !== "") p.setFee({ minFee: Number(e.target.value) });
              }}
              className="w-10 border-b border-rule bg-transparent text-right tabular-nums text-ink outline-none"
            />
            <span>{text.dca_min_fee_unit}</span>
          </div>
        </fieldset>
      </div>

      {chart.length > 1 && (
        <figure aria-label={text.dca_chart_aria}>
          <DcaChart
            data={chart}
            xKey="date"
            xFormat={(v) => String(v).slice(0, 7)}
            lines={[
              { key: "invested", label: text.dca_chart_invested, color: COLORS.invested, dashed: true },
              { key: "stock", label: p.name, color: COLORS.stock },
              ...(p.compareCode && results?.cmp ? [{ key: "compare", label: p.compareName, color: COLORS.compare }] : []),
            ]}
          />
        </figure>
      )}

      {r && (
        <p className="text-[15px] leading-relaxed text-ink-soft">
          {r.worst
            ? fill(text.dca_worst_line, { loss: formatPercent(r.worst.loss), date: r.worst.date, months: r.monthsBelowCost, count: r.purchases })
            : text.dca_never_below}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[20rem] text-sm" aria-busy={!results}>
          <thead>
            <tr className="border-b border-rule text-xs text-muted">
              <th scope="col" className="py-2 text-left font-normal" />
              {columns.map((c) => (
                <th key={c.label} scope="col" className="py-2 pl-2 text-right font-normal">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-rule last:border-b-0">
                <th scope="row" className="py-2 text-left font-normal text-muted">
                  {row.label}
                </th>
                {columns.map((c) => (
                  <td key={c.label} className={`py-2 pl-2 text-right tabular-nums ${row.strong ? "font-semibold text-ink" : "text-ink-soft"}`}>
                    {c.r ? row.value(c.r) : text.dca_loading}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">{text.dca_spread_title}</h3>
        {(results?.spreads ?? []).map((s, i) =>
          s ? (
            <p key={s.horizon} className="text-sm leading-relaxed text-ink-soft">
              {fill(text.dca_spread_line, {
                horizon: s.horizon,
                count: s.count,
                worst: signed(s.worst.returnRate),
                worst_start: s.worst.start.slice(0, 7),
                median: signed(s.median),
                best: signed(s.best.returnRate),
                best_start: s.best.start.slice(0, 7),
                positive: s.positive,
              })}
            </p>
          ) : (
            <p key={i} className="text-sm text-muted">
              {fill(text.dca_spread_none, { horizon: SPREAD_HORIZONS[i] })}
            </p>
          ),
        )}
      </section>

      {r && r.yearly.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">{text.dca_yearly_title}</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-rule text-xs text-muted">
                {[text.dca_year, text.dca_year_invested, text.dca_year_dividends, text.dca_year_value].map((h, i) => (
                  <th key={h} scope="col" className={`py-1.5 font-normal ${i ? "text-right" : "text-left"}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.yearly.map((y) => (
                <tr key={y.year} className="border-b border-rule last:border-b-0 tabular-nums">
                  <td className="py-1.5 text-ink">{y.year}</td>
                  <td className="py-1.5 text-right text-ink-soft">{formatNumber(y.invested, 0)}</td>
                  <td className="py-1.5 text-right text-ink-soft">{formatNumber(y.dividends, 0)}</td>
                  <td className="py-1.5 text-right text-ink">{formatNumber(y.value, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {r?.shortHistory && <p className="text-xs text-muted">{fill(text.dca_short, { years: r.years })}</p>}
      <p className="text-xs leading-relaxed text-muted">{text.dca_note}</p>
    </div>
  );
}

function ProjectionView({ text, monthly, projYears, setProjYears, rateTexts, setRateTexts }: {
  text: Record<string, string>;
  monthly: number;
  projYears: number;
  setProjYears: (v: number) => void;
  rateTexts: string[];
  setRateTexts: (v: string[]) => void;
}) {
  const rates = rateTexts.map((t) => Number(t) / 100).map((r) => (Number.isFinite(r) && r > -1 ? r : null));
  const series = rates.map((r) => (r === null || !(monthly > 0) ? null : projection(monthly, projYears, r)));
  const chart = Array.from({ length: projYears + 1 }, (_, year) => {
    const row: Record<string, number> = { year, invested: monthly * 12 * year };
    series.forEach((s, i) => s && (row[`r${i}`] = Math.round(s[year].value)));
    return row;
  });
  const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;

  return (
    <div className="space-y-6">
      <p className="border-l-2 border-accent pl-3 text-sm font-medium text-ink">{text.dca_proj_disclaimer}</p>
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
        <fieldset className="space-y-1">
          <legend className="text-xs text-muted">{text.dca_years}</legend>
          <div className="flex border border-rule">
            {PROJECTION_YEARS.map((y) => (
              <button
                key={y}
                type="button"
                aria-pressed={projYears === y}
                onClick={() => setProjYears(y)}
                className={`flex-1 py-1.5 ${projYears === y ? "bg-ink text-paper" : "text-ink-soft hover:bg-surface"}`}
              >
                {fill(text.dca_years_option, { years: y })}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-1">
          <legend className="text-xs text-muted">{text.dca_proj_rates}</legend>
          <div className="flex items-center gap-2 py-1">
            {rateTexts.map((t, i) => (
              <span key={i} className="flex items-center gap-0.5">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  aria-label={`${text.dca_proj_rates} ${i + 1}（%）`}
                  value={t}
                  onChange={(e) => setRateTexts(rateTexts.map((x, j) => (j === i ? e.target.value : x)))}
                  className="w-10 border-b border-rule bg-transparent text-right tabular-nums text-ink outline-none"
                />
                <span className="text-ink-soft">%</span>
              </span>
            ))}
          </div>
        </fieldset>
      </div>

      {monthly > 0 && (
        <figure aria-label={text.dca_proj_chart_aria}>
          <DcaChart
            data={chart}
            xKey="year"
            xFormat={(v) => fill(text.dca_years_option, { years: v })}
            lines={[
              { key: "invested", label: text.dca_chart_invested, color: COLORS.invested, dashed: true },
              ...rates.flatMap((r, i) => (r === null ? [] : [{ key: `r${i}`, label: fill(text.dca_proj_series, { rate: pct(r) }), color: COLORS.rates[i] }])),
            ]}
          />
        </figure>
      )}

      <ul className="space-y-1 text-sm tabular-nums text-ink-soft">
        {series.map((s, i) =>
          s && rates[i] !== null ? (
            <li key={i}>
              {fill(text.dca_proj_line, { rate: pct(rates[i]!), years: projYears, value: formatNumber(s[projYears].value, 0), invested: formatNumber(s[projYears].invested, 0) })}
            </li>
          ) : null,
        )}
      </ul>
      <p className="text-xs leading-relaxed text-muted">{text.dca_proj_note}</p>
    </div>
  );
}
