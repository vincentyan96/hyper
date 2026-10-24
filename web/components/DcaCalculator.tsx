"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

import {
  backtest,
  DEFAULT_FEE,
  startSpread,
  type DcaParams,
  type DcaResult,
  type DcaSeries,
} from "@/lib/dca/backtest";
import {
  AMOUNT_MAX,
  AMOUNT_MIN,
  amountAt,
  annualizedTotalReturn,
  positionOf,
  scenario,
  trailingYield,
} from "@/lib/dca/projection";
import Footnote from "@/components/Footnote";
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import { THEME } from "@/lib/theme";

// Recharts loads after the numbers; fixed-height placeholder avoids layout shift.
const DcaChart = dynamic(() => import("@/components/DcaChart"), {
  ssr: false,
  loading: () => <div className="h-60 w-full bg-rule/40 sm:h-72" />,
});

const YEAR_OPTIONS = [1, 3, 5];
const DAY_OPTIONS = [1, 6, 16, 26];
const SPREAD_HORIZONS = [1, 3];
// projection sliders (Vincent's spec: 1–20 years, 1%–30% a year)
const PROJ_YEARS = { min: 1, max: 20, initial: 10 };
const PROJ_RATE = { min: 1, max: 30, step: 0.5, initial: 5 };
const COLORS = {
  invested: THEME.neutral,
  stock: THEME.brand,
  value: THEME.stock,
};

/** A slider with a number box beside it for typing an exact value. */
function SliderField({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  position,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (v: number) => void;
  /** non-linear sliders: value <-> 0–1000 thumb position */
  position?: { of: (v: number) => number; at: (p: number) => number };
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted">{label}</span>
        <span className="flex items-center gap-1">
          <input
            type="number"
            inputMode="decimal"
            aria-label={`${label}（${unit}）`}
            min={min}
            max={max}
            step={step}
            value={typed ?? String(value)}
            onChange={(e) => {
              setTyped(e.target.value);
              const v = Number(e.target.value);
              if (e.target.value !== "" && Number.isFinite(v) && v >= min && v <= max) onChange(v);
            }}
            onBlur={() => {
              const v = Number(typed);
              if (typed !== null) onChange(Number.isFinite(v) && typed !== "" ? clamp(v) : value);
              setTyped(null);
            }}
            className="w-28 rounded-lg border border-rule bg-surface px-2 py-1 text-right text-sm tabular-nums text-ink"
          />
          <span className="text-sm text-ink-soft">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        aria-label={label}
        min={position ? 0 : min}
        max={position ? 1000 : max}
        step={position ? 1 : step}
        value={position ? position.of(value) : value}
        onChange={(e) => {
          setTyped(null);
          const p = Number(e.target.value);
          onChange(position ? position.at(p) : p);
        }}
        className="w-full accent-[var(--color-brand)]"
      />
      <div className="flex justify-between text-xs tabular-nums text-muted">
        <span>{formatNumber(min, 0)}</span>
        <span>{formatNumber(max, 0)}</span>
      </div>
    </div>
  );
}

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k: string) =>
    String(values[k] ?? ""),
  );
}

async function loadJson<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

const signed = (v: number) => `${v > 0 ? "+" : ""}${formatPercent(v)}`;

interface Props {
  code: string;
  name: string;
  text: Record<string, string>;
  /** series embedded at build time so the default result shows without waiting for a download */
  initialSeries?: DcaSeries;
}

export default function DcaCalculator({
  code,
  name,
  text,
  initialSeries,
}: Props) {
  const [tab, setTab] = useState<"backtest" | "projection">("backtest");
  const [stock, setStock] = useState<DcaSeries | null>(initialSeries ?? null);
  const [failed, setFailed] = useState(false);
  const [params, setParams] = useState<DcaParams>({
    monthlyAmount: 10000,
    years: 5,
    day: 6,
    reinvest: true,
    fee: DEFAULT_FEE,
  });
  const [projYears, setProjYears] = useState(PROJ_YEARS.initial);
  const [projRate, setProjRate] = useState(PROJ_RATE.initial);
  const [projReinvest, setProjReinvest] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!initialSeries)
      loadJson<DcaSeries>(`/data/dca/${code}.json`)
        .then((s) => !cancelled && setStock(s))
        .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [code, initialSeries]);

  const results = useMemo(() => {
    if (!stock || !(params.monthlyAmount > 0)) return null;
    const reinvest = backtest(stock, { ...params, reinvest: true });
    const cash = backtest(stock, { ...params, reinvest: false });
    const spreads = SPREAD_HORIZONS.map((h) =>
      startSpread(stock, { ...params, reinvest: true }, h),
    );
    return { reinvest, cash, spreads };
  }, [stock, params]);

  if (failed) return <p className="text-ink-soft">{text.dca_error}</p>;

  const set = <K extends keyof DcaParams>(key: K, value: DcaParams[K]) =>
    setParams((p) => ({ ...p, [key]: value }));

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

      <SliderField
        label={text.dca_amount}
        value={params.monthlyAmount}
        min={AMOUNT_MIN}
        max={AMOUNT_MAX}
        step={1000}
        unit="元"
        onChange={(v) => set("monthlyAmount", v)}
        position={{ of: positionOf, at: amountAt }}
      />

      {tab === "backtest" ? (
        <BacktestView {...{ text, name, params, set, results, code }} />
      ) : (
        <ProjectionView
          {...{
            text,
            name,
            stock,
            monthly: params.monthlyAmount,
            projYears,
            setProjYears,
            projRate,
            setProjRate,
            projReinvest,
            setProjReinvest,
          }}
        />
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
  results: {
    reinvest: DcaResult | null;
    cash: DcaResult | null;
    spreads: ReturnType<typeof startSpread>[];
  } | null;
}

function BacktestView(p: BacktestProps) {
  const { text, results } = p;
  const r = results?.reinvest;
  const columns: { label: string; r: DcaResult | null | undefined }[] = [
    { label: fill(text.dca_reinvest_col, { name: p.name }), r },
    { label: fill(text.dca_cash_col, { name: p.name }), r: results?.cash },
  ];
  const rows: {
    label: string;
    value: (x: DcaResult) => string;
    strong?: boolean;
  }[] = [
    { label: text.dca_invested, value: (x) => formatNumber(x.invested, 0) },
    { label: text.dca_value, value: (x) => formatNumber(x.value, 0) },
    { label: text.dca_dividends, value: (x) => formatNumber(x.dividends, 0) },
    { label: text.dca_fees, value: (x) => formatNumber(x.fees, 0) },
    {
      label: text.dca_return,
      value: (x) => formatPercent(x.returnRate),
      strong: true,
    },
    {
      label: text.dca_xirr,
      value: (x) => (x.xirr === null ? "—" : formatPercent(x.xirr)),
      strong: true,
    },
    {
      label: text.dca_worst,
      value: (x) => (x.worst ? formatPercent(x.worst.loss) : "—"),
    },
    { label: text.dca_below, value: (x) => formatNumber(x.monthsBelowCost, 0) },
  ];

  // chart: one row per purchase date
  const chart = (r?.timeline ?? []).map((t) => ({
    date: t.date,
    invested: t.invested,
    stock: Math.round(t.value),
  }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
        <label className="space-y-1">
          <span className="block text-xs text-muted">{text.dca_day}</span>
          <select
            value={p.params.day}
            onChange={(e) => p.set("day", Number(e.target.value))}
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
                aria-pressed={p.params.years === y}
                onClick={() => p.set("years", y)}
                className={`flex-1 py-1.5 ${p.params.years === y ? "bg-ink text-paper" : "text-ink-soft hover:bg-surface"}`}
              >
                {fill(text.dca_years_option, { years: y })}
              </button>
            ))}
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
              {
                key: "invested",
                label: text.dca_chart_invested,
                color: COLORS.invested,
                dashed: true,
              },
              { key: "stock", label: p.name, color: COLORS.stock },
            ]}
          />
        </figure>
      )}

      {r && (
        <p className="text-[15px] leading-relaxed text-ink-soft">
          {r.worst
            ? fill(text.dca_worst_line, {
                loss: formatPercent(r.worst.loss),
                date: r.worst.date,
                months: r.monthsBelowCost,
                count: r.purchases,
              })
            : text.dca_never_below}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[20rem] text-sm" aria-busy={!results}>
          <thead>
            <tr className="border-b border-rule text-xs text-muted">
              <th scope="col" className="py-2 text-left font-normal" />
              {columns.map((c) => (
                <th
                  key={c.label}
                  scope="col"
                  className="py-2 pl-2 text-right font-normal"
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.label}
                className="border-b border-rule last:border-b-0"
              >
                <th
                  scope="row"
                  className="py-2 text-left font-normal text-muted"
                >
                  {row.label}
                </th>
                {columns.map((c) => (
                  <td
                    key={c.label}
                    className={`py-2 pl-2 text-right tabular-nums ${row.strong ? "font-semibold text-ink" : "text-ink-soft"}`}
                  >
                    {c.r ? row.value(c.r) : text.dca_loading}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">
          {text.dca_spread_title}
        </h3>
        {(results?.spreads ?? []).map((s, i) =>
          s ? (
            <p
              key={s.horizon}
              className="text-sm leading-relaxed text-ink-soft"
            >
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
          <h3 className="text-sm font-semibold text-ink">
            {text.dca_yearly_title}
          </h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-rule text-xs text-muted">
                {[
                  text.dca_year,
                  text.dca_year_invested,
                  text.dca_year_dividends,
                  text.dca_year_value,
                ].map((h, i) => (
                  <th
                    key={h}
                    scope="col"
                    className={`py-1.5 font-normal ${i ? "text-right" : "text-left"}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.yearly.map((y) => (
                <tr
                  key={y.year}
                  className="border-b border-rule last:border-b-0 tabular-nums"
                >
                  <td className="py-1.5 text-ink">{y.year}</td>
                  <td className="py-1.5 text-right text-ink-soft">
                    {formatNumber(y.invested, 0)}
                  </td>
                  <td className="py-1.5 text-right text-ink-soft">
                    {formatNumber(y.dividends, 0)}
                  </td>
                  <td className="py-1.5 text-right text-ink">
                    {formatNumber(y.value, 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {r?.shortHistory && (
        <p className="text-xs text-muted">
          {fill(text.dca_short, { years: r.years })}
        </p>
      )}
      <Footnote label={text.dca_rules}>
        <p>{text.dca_note}</p>
      </Footnote>
    </div>
  );
}

function ProjectionView({
  text,
  name,
  stock,
  monthly,
  projYears,
  setProjYears,
  projRate,
  setProjRate,
  projReinvest,
  setProjReinvest,
}: {
  text: Record<string, string>;
  name: string;
  stock: DcaSeries | null;
  monthly: number;
  projYears: number;
  setProjYears: (v: number) => void;
  projRate: number;
  setProjRate: (v: number) => void;
  projReinvest: boolean;
  setProjReinvest: (v: boolean) => void;
}) {
  const past = useMemo(() => (stock ? annualizedTotalReturn(stock) : null), [stock]);
  const dividendYield = useMemo(() => (stock ? trailingYield(stock) : 0), [stock]);
  const rows = monthly > 0 ? scenario(monthly, projYears, projRate / 100, dividendYield, projReinvest) : null;
  const end = rows?.[rows.length - 1];
  const chart = (rows ?? []).map((r) => ({ year: r.year, invested: r.invested, value: Math.round(r.value) }));

  return (
    <div className="space-y-6">
      <p className="border-l-2 border-accent pl-3 text-sm font-medium text-ink">
        {text.dca_proj_disclaimer}
      </p>
      <div className="space-y-5">
        <SliderField
          label={text.dca_years_slider}
          value={projYears}
          min={PROJ_YEARS.min}
          max={PROJ_YEARS.max}
          step={1}
          unit="年"
          onChange={(v) => setProjYears(Math.round(v))}
        />
        <div className="space-y-2">
          <SliderField
            label={text.dca_proj_rate}
            value={projRate}
            min={PROJ_RATE.min}
            max={PROJ_RATE.max}
            step={PROJ_RATE.step}
            unit="%"
            onChange={setProjRate}
          />
          <p className="rounded-xl bg-paper px-3 py-2 text-xs leading-relaxed text-ink-soft">
            {past
              ? fill(text.dca_proj_ref, { name, years: formatOneDecimal(past.years), rate: formatPercent(past.rate) })
              : text.dca_proj_ref_none}
            <span className="block text-muted">{text.dca_proj_ref_note}</span>
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={projReinvest}
            onChange={(e) => setProjReinvest(e.target.checked)}
            className="size-4 accent-[var(--color-brand)]"
          />
          {text.dca_proj_reinvest}
        </label>
        {!projReinvest && (
          <p className="text-xs leading-relaxed text-muted">
            {fill(text.dca_proj_yield_note, { yield: formatPercent(dividendYield) })}
          </p>
        )}
      </div>

      {end && (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(
            [
              [text.dca_proj_invested, end.invested],
              [text.dca_proj_final, end.value],
              ...(projReinvest ? [] : [[text.dca_proj_dividends, end.dividends]]),
            ] as [string, number][]
          ).map(([label, v]) => (
            <div key={label} className="rounded-xl bg-paper px-3 py-2.5">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums text-ink">{formatNumber(Math.round(v), 0)} 元</dd>
            </div>
          ))}
        </dl>
      )}

      {rows && (
        <figure aria-label={text.dca_proj_chart_aria}>
          <DcaChart
            data={chart}
            xKey="year"
            xFormat={(v) => fill(text.dca_years_option, { years: v })}
            lines={[
              { key: "invested", label: text.dca_chart_invested, color: COLORS.invested, dashed: true },
              { key: "value", label: fill(text.dca_proj_series, { rate: `${projRate}%` }), color: COLORS.value },
            ]}
          />
        </figure>
      )}
      <p className="text-xs leading-relaxed text-muted">{text.dca_proj_note}</p>
    </div>
  );
}
