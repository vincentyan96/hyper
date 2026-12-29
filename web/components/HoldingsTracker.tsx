"use client";

import { Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { useEffect, useId, useState } from "react";

import HoldingsManager from "@/components/HoldingsManager";
import PhotoImport from "@/components/PhotoImport";
import StarNote from "@/components/StarNote";
import Tabs from "@/components/Tabs";
import { formatNumber, formatPercent, formatPrice } from "@/lib/format";
import { type FeeRules, validDiscount } from "@/lib/portfolio/fees";
import { type Holding, collapse, mergeHoldings, upsertHolding, validCost } from "@/lib/portfolio/holdings";
import { loadManual, saveDiscount, saveManual } from "@/lib/portfolio/local";
import { useDiscount } from "@/lib/portfolio/useHoldings";
import { loadHoldings, onHoldingsChange, saveHoldings } from "@/lib/portfolio/store";
import { type Quote, type Tracking, track } from "@/lib/portfolio/tracking";

export type TrackerQuote = Quote & { name: string; href: string | null };

// Home 持股追蹤 card: one summary over the 我的持股 list (filled from broker screenshots) and the
// 手動輸入 list kept in this card. The profit counts the commission and sell tax.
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
const MAX_HITS = 6;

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
    label: `${p.code} ${quotes[p.code]?.name ?? ""}`,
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
      <figcaption className="text-[13px] text-muted">{text.track_weights}</figcaption>
      <div className="flex items-center gap-4">
        <Donut slices={slices} />
        <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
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
        <span className="block text-base font-semibold leading-tight">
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
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:items-start">
      <div className="min-w-0 space-y-3">
        <div className="rounded-xl bg-paper p-4">
          <div className="flex items-center gap-1 text-[13px] text-muted">
            {text.track_value}
            <StarNote
              label={text.track_cost_label}
              align="left"
              icon={<Wallet size={14} aria-hidden="true" />}
            >
              <span className="block tabular-nums">
                {data.cost > 0
                  ? fill(text.track_cost, { cost: yuan(data.cost), fee: yuan(data.buy_fee) })
                  : text.track_cost_none}
              </span>
              {data.sell_fee + data.sell_tax > 0 && (
                <span className="mt-1 block tabular-nums">
                  {fill(text.track_fees, { sell_fee: yuan(data.sell_fee), tax: yuan(data.sell_tax) })}
                </span>
              )}
            </StarNote>
          </div>
          <p className="mt-1 font-display text-[26px] font-semibold tabular-nums tracking-tight text-ink">
            {yuan(data.value)}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-rule pt-3">
            <div className="min-w-0">
              <dt className="text-xs text-muted">{text.track_pnl}</dt>
              <dd className="mt-0.5">{change(data.pnl, data.pnl_pct)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted">{text.track_day}</dt>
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
      <Weights data={data} quotes={quotes} text={text} />
    </div>
  );
}

type Draft = { code: string | null; query: string; shares: string; cost: string; editing: boolean };

function ManualEditor({
  list,
  quotes,
  text,
  onChange,
}: {
  list: Holding[];
  quotes: Record<string, TrackerQuote>;
  text: Record<string, string>;
  onChange: (next: Holding[]) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ids = { stock: useId(), shares: useId(), cost: useId() };
  const entries = Object.entries(quotes);

  const q = draft && !draft.code ? draft.query.trim().toLowerCase() : "";
  const hits = q
    ? entries
        .filter(([code, v]) => code.toLowerCase().startsWith(q) || v.name.toLowerCase().includes(q))
        .slice(0, MAX_HITS)
    : [];

  const save = () => {
    if (!draft) return;
    if (!draft.code) return setError(text.track_manual_pick);
    const shares = Math.round(Number(draft.shares.replace(/[^\d.]/g, "")));
    if (!(shares > 0)) return setError(text.track_manual_bad_shares);
    const cost = validCost(Number(draft.cost.replace(/[^\d.]/g, "")));
    onChange(upsertHolding(list, { code: draft.code, shares, ...(cost !== undefined && { cost }) }));
    setDraft(null);
    setError(null);
  };

  const input =
    "h-10 w-full rounded-lg border border-rule bg-surface px-3 text-base tabular-nums text-ink placeholder:text-muted";

  return (
    <div className="space-y-3">
      {draft ? (
        <div className="space-y-3 rounded-xl bg-paper p-3">
          <div className="space-y-1">
            <label htmlFor={ids.stock} className="text-[13px] text-muted">
              {text.track_manual_stock}
            </label>
            <input
              id={ids.stock}
              type="search"
              autoComplete="off"
              disabled={draft.editing}
              value={draft.query}
              onChange={(e) => setDraft({ ...draft, code: null, query: e.target.value })}
              className={`${input} disabled:text-ink-soft`}
            />
            {q && (
              <ul className="divide-y divide-rule rounded-lg bg-surface">
                {hits.length === 0 ? (
                  <li className="px-3 py-2 text-sm text-muted">{text.track_manual_none}</li>
                ) : (
                  hits.map(([code, v]) => (
                    <li key={code}>
                      <button
                        type="button"
                        className="block w-full px-3 py-2 text-left text-sm text-ink hover:bg-paper"
                        onClick={() => {
                          const held = list.find((x) => x.code === code);
                          setDraft({
                            ...draft,
                            code,
                            query: `${code} ${v.name}`,
                            shares: held?.shares ? String(held.shares) : draft.shares,
                            cost: held?.cost !== undefined ? String(held.cost) : draft.cost,
                          });
                        }}
                      >
                        <span className="mr-1.5 tabular-nums text-muted">{code}</span>
                        {v.name}
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor={ids.shares} className="text-[13px] text-muted">
                {text.track_manual_shares}
              </label>
              <input
                id={ids.shares}
                inputMode="numeric"
                value={draft.shares}
                onChange={(e) => setDraft({ ...draft, shares: e.target.value.replace(/[^\d,]/g, "") })}
                className={`${input} text-right`}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={ids.cost} className="text-[13px] text-muted">
                {text.track_manual_cost}
              </label>
              <input
                id={ids.cost}
                inputMode="decimal"
                value={draft.cost}
                onChange={(e) => setDraft({ ...draft, cost: e.target.value.replace(/[^\d.,]/g, "") })}
                className={`${input} text-right`}
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="text-sm text-ink-soft">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="rounded-lg border border-rule px-4 py-2 text-sm text-ink-soft"
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
            >
              {text.track_manual_cancel}
            </button>
            <button
              type="button"
              className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white"
              onClick={save}
            >
              {text.track_manual_save}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 py-3 text-base font-medium text-white hover:bg-navy/90"
          onClick={() => setDraft({ code: null, query: "", shares: "", cost: "", editing: false })}
        >
          <Plus size={16} aria-hidden="true" />
          {text.track_manual_add}
        </button>
      )}

      {list.length > 0 && (
        <div className="space-y-1">
          <p className="text-[13px] text-muted">{text.track_manual_title}</p>
          <ul className="divide-y divide-rule">
            {list.map((h) => {
              const name = quotes[h.code]?.name ?? h.code;
              return (
                <li key={h.code} className="flex items-center gap-2 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">
                      <span className="mr-1.5 tabular-nums text-muted">{h.code}</span>
                      {name}
                    </span>
                    <span className="block text-xs tabular-nums text-muted">
                      {fill(text.track_manual_row, {
                        shares: formatNumber(h.shares ?? 0, 0),
                        cost: h.cost !== undefined ? `${formatPrice(h.cost)} 元` : "—",
                      })}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`${text.track_manual_edit}：${name}`}
                    className="rounded-lg p-2 text-muted hover:text-ink"
                    onClick={() => {
                      setError(null);
                      setDraft({
                        code: h.code,
                        query: name,
                        shares: h.shares ? String(h.shares) : "",
                        cost: h.cost !== undefined ? String(h.cost) : "",
                        editing: true,
                      });
                    }}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`${text.track_manual_delete}：${name}`}
                    className="rounded-lg p-2 text-muted hover:text-ink"
                    onClick={() => {
                      if (window.confirm(fill(text.track_manual_delete_confirm, { name })))
                        onChange(list.filter((x) => x.code !== h.code));
                    }}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The commission discount, read from this browser. */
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
      <span>{fill(text.track_discount_note, { min: rules.min_fee })}</span>
    </div>
  );
}

type TrackerProps = {
  quotes: Record<string, TrackerQuote>;
  asOf: string;
  text: Record<string, string>;
  rules: FeeRules;
  /** the two tab labels: 拍照上傳, 手動輸入 */
  tabs: [string, string];
};

/**
 * 持股追蹤: one summary on top over both lists (the 我的持股 list filled from screenshots, and
 * the list typed in this card), a tab with one action each, then the shared commission discount.
 */
export default function HoldingsTracker({ quotes, asOf, text, rules, tabs }: TrackerProps) {
  // null until read from this browser (avoids a flash of the empty state)
  const [photo, setPhoto] = useState<Holding[] | null>(null);
  const [manual, setManual] = useState<Holding[] | null>(null);
  const discount = useDiscount(rules.default_discount);
  useEffect(() => {
    const sync = () => {
      setPhoto(loadHoldings());
      setManual(loadManual());
    };
    sync();
    return onHoldingsChange(sync);
  }, []);
  const securities = Object.entries(quotes).map(([code, q]) => ({ code, name: q.name }));

  if (photo === null || manual === null) return <div className="h-24" aria-hidden="true" />;
  // a code in both lists counts once: shares added, average cost weighted by shares
  const data = track(collapse([...photo, ...manual]), quotes, { ...rules, discount });
  return (
    <div className="space-y-3">
      {data && <Summary data={data} quotes={quotes} asOf={asOf} text={text} />}
      {/* nothing to manage yet: the tabs below are the way in */}
      {photo.length + manual.length > 0 && (
        <HoldingsManager
          lists={{ photo, manual }}
          quotes={quotes}
          text={text}
          onChange={(next) => {
            setPhoto(next.photo);
            setManual(next.manual);
            saveHoldings(next.photo);
            saveManual(next.manual);
          }}
        />
      )}
      <Tabs labels={tabs}>
        <PhotoImport
          securities={securities}
          text={text}
          onConfirm={(incoming) => {
            const next = mergeHoldings(loadHoldings(), incoming);
            setPhoto(next);
            saveHoldings(next);
          }}
        />
        <ManualEditor
          list={manual}
          quotes={quotes}
          text={text}
          onChange={(next) => {
            setManual(next);
            saveManual(next);
          }}
        />
      </Tabs>
      <DiscountField discount={discount} rules={rules} text={text} />
    </div>
  );
}
