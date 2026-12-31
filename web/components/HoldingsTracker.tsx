"use client";

import { Wallet } from "lucide-react";
import { useEffect, useId, useState } from "react";

import Aura from "@/components/Aura";
import HoldingsManager from "@/components/HoldingsManager";
import PhotoImport from "@/components/PhotoImport";
import StarNote, { BulbIcon } from "@/components/StarNote";
import { formatNumber, formatPercent } from "@/lib/format";
import { type FeeRules, commission, validDiscount } from "@/lib/portfolio/fees";
import { type Holding, mergeHoldings } from "@/lib/portfolio/holdings";
import { saveDiscount } from "@/lib/portfolio/local";
import { useDiscount } from "@/lib/portfolio/useHoldings";
import { loadHoldings, onHoldingsChange, saveHoldings } from "@/lib/portfolio/store";
import { type Quote, type Tracking, track } from "@/lib/portfolio/tracking";

export type TrackerQuote = Quote & { name: string; href: string | null };

// Home 持股追蹤 card: one summary over the holdings kept in this browser. The profit counts the
// commission and sell tax.
// Everything stays in this browser: prices come from the site's own JSON.
const MAX_SLICES = 5;
const SLICE_COLOURS = [
  "var(--color-brand)",
  "var(--color-etf)",
  "var(--color-portfolio)",
  "var(--color-gold)",
  "#5e5ce6",
];
const OTHER_COLOUR = "var(--color-muted)";

const yuan = (v: number) => `${formatNumber(Math.round(v), 0)} 元`;
const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? `{${k}}`));

function Donut({
  slices,
}: {
  slices: { label: string; weight: number; colour: string }[];
}) {
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 120 120" className="h-32 w-32 shrink-0" aria-hidden="true">
      <circle cx="60" cy="60" r={r} fill="none" stroke="var(--color-paper)" strokeWidth="18" />
      {slices.map((s) => {
        const len = s.weight * c;
        const el = (
          <circle
            key={s.label}
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke={s.colour}
            strokeWidth="18"
            strokeDasharray={`${Math.max(0, len - (slices.length > 1 ? 1 : 0))} ${c}`}
            strokeDashoffset={-offset}
            transform="rotate(-90 60 60)"
          />
        );
        offset += len;
        return el;
      })}
    </svg>
  );
}

function Weights({
  data,
  quotes,
  text,
}: {
  data: Tracking;
  quotes: Record<string, TrackerQuote>;
  text: Record<string, string>;
}) {
  const top = data.positions.slice(0, MAX_SLICES);
  const rest = data.positions.slice(MAX_SLICES);
  const slices = top.map((p, i) => ({
    label: quotes[p.code]?.name ?? p.code,
    weight: p.weight,
    colour: SLICE_COLOURS[i],
  }));
  if (rest.length)
    slices.push({
      label: text.track_other,
      weight: rest.reduce((s, p) => s + p.weight, 0),
      colour: OTHER_COLOUR,
    });
  return (
    <figure className="min-w-0 space-y-3">
      <figcaption className="text-[22px] font-bold tracking-[-0.022em] text-ink">{text.track_weights}</figcaption>
      <div className="flex items-center gap-4 sm:gap-6">
        <Donut slices={slices} />
        <ul className="min-w-0 flex-1 space-y-2.5 text-[15px]">
          {slices.map((s) => (
            <li key={s.label} className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: s.colour }}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate text-ink">{s.label}</span>
              <span className="shrink-0 tabular-nums text-ink">{formatPercent(s.weight)}</span>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

function Summary({
  data,
  quotes,
  asOf,
  text,
}: {
  data: Tracking;
  quotes: Record<string, TrackerQuote>;
  asOf: string;
  text: Record<string, string>;
}) {
  // amount over percentage, so a seven-digit amount still fits half a phone screen
  const change = (v: number | null, pct: number | null) =>
    v === null ? (
      <span className="text-sm text-muted">—</span>
    ) : (
      <span
        className={`block tabular-nums ${v > 0 ? "text-price-up" : v < 0 ? "text-price-down" : "text-price-flat"}`}
      >
        <span className="block text-[19px] font-semibold leading-tight tracking-tight">
          <span aria-hidden="true" className="mr-0.5 text-xs">
            {v > 0 ? "▲" : v < 0 ? "▼" : ""}
          </span>
          <span className="sr-only">{v > 0 ? "+" : v < 0 ? "-" : ""}</span>
          {yuan(Math.abs(v))}
        </span>
        {pct !== null && <span className="block text-xs">{formatPercent(Math.abs(pct))}</span>}
      </span>
    );
  const notes = [
    data.missing_cost && fill(text.track_missing_cost, { count: data.missing_cost }),
    data.missing_shares && fill(text.track_missing_shares, { count: data.missing_shares }),
    data.unpriced && fill(text.track_unpriced, { count: data.unpriced }),
  ].filter(Boolean) as string[];
  return (
    <div className="space-y-8 sm:space-y-10">
      <div className="relative min-w-0 space-y-4">
        <Aura value={data.day} />
        <div>
          <div className="flex items-center gap-1 text-[15px] text-muted">
            {text.track_value}
            <StarNote
              label={text.track_cost_label}
              align="left"
              icon={<Wallet size={14} aria-hidden="true" />}
            >
              <span className="block tabular-nums">
                {data.cost > 0
                  ? fill(data.buy_fee > 0 ? text.track_cost_estimated : text.track_cost, {
                      cost: yuan(data.cost),
                      fee: yuan(data.buy_fee),
                    })
                  : text.track_cost_none}
              </span>
              {data.sell_fee + data.sell_tax > 0 && (
                <span className="mt-1 block tabular-nums">
                  {fill(text.track_fees, { sell_fee: yuan(data.sell_fee), tax: yuan(data.sell_tax) })}
                </span>
              )}
            </StarNote>
          </div>
          <p className="hero-number mt-1 tabular-nums text-ink">
            {formatNumber(Math.round(data.value), 0)}
            <span className="ml-2 text-[0.38em] font-semibold tracking-normal text-muted">元</span>
          </p>
          <dl className="mt-6 grid grid-cols-2 gap-4 sm:max-w-md">
            <div className="min-w-0">
              <dt className="text-[13px] text-muted">{text.track_pnl}</dt>
              <dd className="mt-0.5">{change(data.pnl, data.pnl_pct)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[13px] text-muted">{text.track_day}</dt>
              <dd className="mt-0.5">{change(data.day, data.day_pct)}</dd>
            </div>
          </dl>
        </div>
        <div className="space-y-0.5 text-xs leading-relaxed text-muted">
          <p className="tabular-nums">{fill(text.track_as_of, { date: asOf })}</p>
          {notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      </div>
      <div className="glass-section rounded-[28px] bg-surface p-5 sm:p-7">
        <Weights data={data} quotes={quotes} text={text} />
      </div>
    </div>
  );
}

/** "手續費折扣 6 折": typed as 折 (1–10), stored as a fraction. */
function DiscountField({
  discount,
  rules,
  text,
}: {
  discount: number;
  rules: FeeRules;
  text: Record<string, string>;
}) {
  const shown = String(Math.round(discount * 1000) / 100);
  const [value, setValue] = useState(shown);
  const id = useId();
  useEffect(() => setValue(shown), [shown]);
  const commit = () => {
    const v = validDiscount(Number(value.replace(/[^\d.]/g, "")) / 10);
    if (v !== undefined && v !== discount) saveDiscount(v);
    else setValue(shown);
  };
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      <label htmlFor={id}>{text.track_discount}</label>
      <span className="flex items-center gap-1">
        <input
          id={id}
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ""))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className="h-8 w-14 rounded-lg border border-rule bg-surface px-2 text-right text-base tabular-nums text-ink"
        />
        {text.track_discount_unit}
      </span>
      <StarNote label={text.track_discount_label} align="left" icon={<BulbIcon />}>
        <span className="block">
          {fill(text.track_discount_note, {
            rate: `${Number((rules.commission_rate * 100).toFixed(4))}%`,
            min: rules.min_fee,
          })}
        </span>
      </StarNote>
    </div>
  );
}

type TrackerProps = {
  quotes: Record<string, TrackerQuote>;
  asOf: string;
  text: Record<string, string>;
  rules: FeeRules;
};

/**
 * 持股追蹤: a summary of the holdings kept in this browser, 管理持股 (add, delete, change shares and
 * the amount paid), the screenshot import that fills the same list, and the commission discount.
 */
export default function HoldingsTracker({ quotes, asOf, text, rules }: TrackerProps) {
  // null until read from this browser (avoids a flash of the empty state)
  const [list, setList] = useState<Holding[] | null>(null);
  const discount = useDiscount(rules.default_discount);
  useEffect(() => {
    const sync = () => setList(loadHoldings());
    sync();
    return onHoldingsChange(sync);
  }, []);
  const securities = Object.entries(quotes).map(([code, q]) => ({ code, name: q.name }));

  if (list === null)
    return (
      <div aria-hidden="true" className="space-y-5">
        <div className="skeleton h-14 w-3/4 rounded-2xl" />
        <div className="skeleton h-48 rounded-[28px]" />
      </div>
    );
  const save = (next: Holding[]) => {
    setList(next);
    saveHoldings(next);
  };
  const fees = { ...rules, discount };
  const data = track(list, quotes, fees);
  return (
    <div className="space-y-5 sm:space-y-6">
      {data ? (
        <Summary data={data} quotes={quotes} asOf={asOf} text={text} />
      ) : (
        <div className="pb-3">
          <p className="hero-line text-ink">{text.track_empty_title}</p>
          <p className="mt-3 text-[17px] leading-relaxed text-muted">{text.track_empty_lead}</p>
        </div>
      )}
      <div className="space-y-4 rounded-[28px] bg-surface p-5 sm:p-7">
      <PhotoImport
        securities={securities}
        text={text}
        withFee={(amount) => amount + commission(amount, fees)}
        onConfirm={(incoming) => save(mergeHoldings(loadHoldings(), incoming))}
      />
      <HoldingsManager list={list} quotes={quotes} text={text} onChange={save} />
      <DiscountField discount={discount} rules={rules} text={text} />
      </div>
    </div>
  );
}
