"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

import type { DcaSeries } from "@/lib/dca/backtest";
import {
  AMOUNT_MAX,
  AMOUNT_MIN,
  amountAt,
  annualizedTotalReturn,
  positionOf,
  scenario,
  trailingYield,
} from "@/lib/dca/projection";
import StarNote, { BulbIcon } from "@/components/StarNote";
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import { THEME } from "@/lib/theme";

// Recharts loads after the numbers; fixed-height placeholder avoids layout shift.
const DcaChart = dynamic(() => import("@/components/DcaChart"), {
  ssr: false,
  loading: () => <div className="h-60 w-full bg-rule/40 sm:h-72" />,
});

// projection sliders (Vincent's spec 2026-11-21: 1–100 years, 1%–200% a year)
const PROJ_YEARS = { min: 1, max: 100, initial: 10 };
const PROJ_RATE = { min: 1, max: 200, step: 0.5, initial: 5 };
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
  const [stock, setStock] = useState<DcaSeries | null>(initialSeries ?? null);
  const [failed, setFailed] = useState(false);
  const [monthly, setMonthly] = useState(10000);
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

  if (failed) return <p className="text-ink-soft">{text.dca_error}</p>;

  return (
    <div className="space-y-6">
      <SliderField
        label={text.dca_amount}
        value={monthly}
        min={AMOUNT_MIN}
        max={AMOUNT_MAX}
        step={1000}
        unit="元"
        onChange={setMonthly}
        position={{ of: positionOf, at: amountAt }}
      />

      <ProjectionView
          {...{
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
          }}
        />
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
      <p className="flex items-start justify-between gap-2 border-l-2 border-accent pl-3 text-sm font-medium text-ink">
        {text.dca_proj_disclaimer_short}
        <StarNote label={text.dca_proj_tip_label} icon={<BulbIcon />}>
          <p>{text.dca_proj_disclaimer}</p>
          <p>
            {past
              ? fill(text.dca_proj_ref, { name, years: formatOneDecimal(past.years), rate: formatPercent(past.rate) })
              : text.dca_proj_ref_none}
            {past && <span className="block text-muted">{text.dca_proj_ref_note}</span>}
          </p>
          {!projReinvest && <p>{fill(text.dca_proj_yield_note, { yield: formatPercent(dividendYield) })}</p>}
          <p className="text-muted">{text.dca_proj_note}</p>
        </StarNote>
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
        <SliderField
          label={text.dca_proj_rate}
          value={projRate}
          min={PROJ_RATE.min}
          max={PROJ_RATE.max}
          step={PROJ_RATE.step}
          unit="%"
          onChange={setProjRate}
        />
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={projReinvest}
            onChange={(e) => setProjReinvest(e.target.checked)}
            className="size-4 accent-[var(--color-brand)]"
          />
          {text.dca_proj_reinvest}
        </label>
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
    </div>
  );
}
