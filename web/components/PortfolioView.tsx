"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";

import LightMark from "@/components/LightMark";
import { formatNumber, formatPercent, formatPrice } from "@/lib/format";
import { allocationSlices } from "@/lib/portfolio/allocation";
import {
  brokerFee,
  DEFAULT_FEE_SETTINGS,
  type Lot,
  lotFee,
  summarizeHolding,
  totals,
} from "@/lib/returns/costs";
import type { IndexEntry, Light } from "@/lib/types";

// Recharts loads only when there is something to chart; fixed-size placeholder avoids layout shift.
const AllocationPie = dynamic(() => import("@/components/AllocationPie"), {
  ssr: false,
  loading: () => (
    <div className="mx-auto aspect-square w-full max-w-[15rem] rounded-full bg-rule/40" />
  ),
});

/** A selectable holding: a stock from index.json or an ETF (no lights / valuation). */
export type Holdable = IndexEntry & { kind?: "stock" | "etf" };

// Holdings live only in this browser (localStorage). Every access is wrapped:
// storage can be blocked or empty, and the page must still work.
// v2 keeps one record per buy order; v1 (code + shares only) is migrated with no price.
const STORAGE_KEY = "portfolio-v2";
const LEGACY_KEY = "portfolio-v1";

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isLot(l: unknown): l is Lot {
  const x = l as Lot;
  return (
    typeof x?.id === "string" &&
    typeof x.code === "string" &&
    x.shares > 0 &&
    (x.price === null || x.price > 0) &&
    (x.fee === null || x.fee >= 0)
  );
}

function load(): Lot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed.filter(isLot) : [];
    }
    const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? "[]") as {
      code: string;
      shares: number;
    }[];
    return Array.isArray(legacy)
      ? legacy
          .filter((h) => typeof h.code === "string" && h.shares > 0)
          .map((h) => ({
            id: newId(),
            code: h.code,
            shares: h.shares,
            price: null,
            fee: null,
          }))
      : [];
  } catch {
    return [];
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore: the list still works for this visit
  }
}

function signedNumber(value: number | null): string {
  if (value === null) return "—";
  return `${value > 0 ? "+" : ""}${formatNumber(value, 0)}`;
}

function signedPercent(value: number | null): string {
  if (value === null) return "—";
  return `${value > 0 ? "+" : ""}${formatPercent(value)}`;
}

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k: string) =>
    String(values[k] ?? ""),
  );
}

interface Props {
  stocks: Holdable[];
  lightLabels: Record<Light, string>;
  zoneLabels: { low: string; mid: string; high: string };
  priceDate: string;
  text: Record<string, string>;
}

export default function PortfolioView({
  stocks,
  lightLabels,
  zoneLabels,
  priceDate,
  text,
}: Props) {
  const [lots, setLots] = useState<Lot[] | null>(null);
  // fees are calculated automatically with the common online-order terms (no settings to fill in)
  const settings = DEFAULT_FEE_SETTINGS;
  const [code, setCode] = useState("");
  const [shares, setShares] = useState("");
  const [price, setPrice] = useState("");
  const [fee, setFee] = useState("");
  const [error, setError] = useState("");
  const [view, setView] = useState<"holding" | "industry">("holding");
  const listId = useId();
  const byCode = useMemo(
    () => new Map(stocks.map((s) => [s.code, s])),
    [stocks],
  );

  useEffect(() => {
    setLots(load());
    // "加入持股" on a stock page links here with ?add=CODE: pre-fill the code field
    const add = new URLSearchParams(window.location.search).get("add");
    if (add && byCode.has(add)) setCode(add);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  const update = (next: Lot[]) => {
    setLots(next);
    store(STORAGE_KEY, next);
  };

  const sharesNum = Math.floor(Number(shares));
  const priceNum = Number(price);
  const previewFee =
    sharesNum > 0 && priceNum > 0
      ? brokerFee(sharesNum * priceNum, settings)
      : null;

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const input = code.trim();
    const match = byCode.get(input) ?? stocks.find((s) => s.name === input);
    if (!match) return setError(fill(text.portfolio_unknown, { code: input }));
    if (!(sharesNum > 0)) return;
    if (!(priceNum > 0)) return setError(text.portfolio_price_invalid);
    const feeNum =
      fee.trim() === "" ? null : Math.max(0, Math.round(Number(fee)));
    update([
      ...(lots ?? []),
      {
        id: newId(),
        code: match.code,
        shares: sharesNum,
        price: priceNum,
        fee: Number.isFinite(feeNum) ? feeNum : null,
      },
    ]);
    setCode("");
    setShares("");
    setPrice("");
    setFee("");
    setError("");
  };

  const codes = [...new Set((lots ?? []).map((l) => l.code))];
  const rows = codes
    .map((c) => ({
      code: c,
      s: byCode.get(c),
      lots: (lots ?? []).filter((l) => l.code === c),
    }))
    .filter((x): x is { code: string; s: Holdable; lots: Lot[] } =>
      Boolean(x.s),
    )
    .map(({ code: c, s, lots: own }) => {
      const sum = summarizeHolding(
        own,
        s.close,
        s.kind === "etf" ? "etf" : "stock",
        settings,
      );
      return { code: c, s, lots: own, sum, value: sum.value };
    });
  const tot = totals(rows.map((r) => r.sum));
  const total = tot.value;
  const income = rows.reduce(
    (sum, r) => sum + r.value * (r.s.dividend_yield ?? 0),
    0,
  );
  const slices = allocationSlices(
    rows.map(({ s, value }) =>
      view === "holding"
        ? { key: s.code, label: s.name, value }
        : { key: s.industry, label: s.industry, value },
    ),
    text.portfolio_other,
  );
  const lightCounts = rows
    .flatMap((r) => r.s.lights)
    .reduce<Record<Light, number>>((acc, l) => ({ ...acc, [l]: acc[l] + 1 }), {
      green: 0,
      yellow: 0,
      red: 0,
      na: 0,
    });

  return (
    <div className="space-y-8">
      <form onSubmit={add} className="space-y-4">
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-[1fr_6rem_7rem_7rem]">
          <label className="col-span-2 min-w-0 space-y-1 sm:col-span-1">
            <span className="block text-xs text-muted">
              {text.portfolio_code}
            </span>
            <input
              list={listId}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="off"
              className="h-9 w-full border-b border-ink bg-transparent py-1 text-lg text-ink outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-muted">
              {text.portfolio_shares}
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={shares}
              onChange={(e) => setShares(e.target.value)}
              className="h-9 w-full border-b border-ink bg-transparent py-1 text-lg tabular-nums text-ink outline-none"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-muted">
              {text.portfolio_price}
            </span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="h-9 w-full border-b border-ink bg-transparent py-1 text-lg tabular-nums text-ink outline-none"
            />
          </label>
          <label className="col-span-2 space-y-1 sm:col-span-1">
            <span className="block text-xs text-muted">
              {text.portfolio_fee}
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              placeholder={
                previewFee !== null
                  ? fill(text.portfolio_fee_placeholder, {
                      fee: formatNumber(previewFee, 0),
                    })
                  : ""
              }
              className="h-9 w-full border-b border-ink bg-transparent py-1 text-lg tabular-nums text-ink outline-none placeholder:text-sm placeholder:text-muted"
            />
          </label>
        </div>
        <datalist id={listId}>
          {stocks.map((s) => (
            <option key={s.code} value={s.code}>
              {s.name}
            </option>
          ))}
        </datalist>
        <div className="flex flex-wrap items-end justify-end gap-3">
          <button
            type="submit"
            className="bg-ink px-4 py-2 text-sm text-paper hover:bg-accent"
          >
            {text.portfolio_add}
          </button>
        </div>
        <p className="text-xs text-muted">{text.portfolio_fee_hint}</p>
      </form>
      {error && (
        <p role="alert" className="-mt-5 text-sm text-poor">
          {error}
        </p>
      )}

      {lots === null ? null : rows.length === 0 ? (
        <p className="text-ink-soft">{text.portfolio_empty}</p>
      ) : (
        <>
          <p className="text-xl font-semibold leading-relaxed text-ink">
            {tot.cost > 0
              ? fill(text.portfolio_lead, {
                  value: formatNumber(total, 0),
                  direction:
                    tot.unrealized >= 0
                      ? text.portfolio_more
                      : text.portfolio_less,
                  diff: formatNumber(Math.abs(tot.unrealized), 0),
                  pct: signedPercent(tot.unrealized / tot.cost),
                })
              : fill(text.portfolio_lead_value, {
                  value: formatNumber(total, 0),
                })}
          </p>
          <dl className="grid grid-cols-2 gap-4 rounded-2xl border border-rule bg-surface p-5 shadow-[0_1px_2px_rgb(16_24_40/0.04)] sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted">{text.portfolio_cost}</dt>
              <dd className="text-xl font-semibold tabular-nums text-ink">
                {tot.cost > 0 ? formatNumber(tot.cost, 0) : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{text.portfolio_value}</dt>
              <dd className="text-xl font-semibold tabular-nums text-ink">
                {formatNumber(total, 0)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">
                {text.portfolio_unrealized}
              </dt>
              <dd className="text-xl font-semibold tabular-nums text-ink">
                {tot.cost > 0 ? `${signedNumber(tot.unrealized)}` : "—"}
                {tot.cost > 0 && (
                  <span className="ml-1 text-sm font-normal text-ink-soft">
                    {signedPercent(tot.unrealized / tot.cost)}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">
                {text.portfolio_sell_costs}
              </dt>
              <dd className="text-lg font-medium tabular-nums text-ink">
                {tot.cost > 0 ? formatNumber(tot.sellCosts, 0) : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{text.portfolio_net}</dt>
              <dd className="text-lg font-medium tabular-nums text-ink">
                {tot.cost > 0 ? signedNumber(tot.net) : "—"}
                {tot.cost > 0 && (
                  <span className="ml-1 text-sm font-normal text-ink-soft">
                    {signedPercent(tot.netPct)}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">
                {text.portfolio_yield}／{text.portfolio_income}
              </dt>
              <dd className="text-lg font-medium tabular-nums text-ink">
                {formatPercent(total > 0 ? income / total : null)}
                <span className="ml-1 text-sm font-normal text-ink-soft">
                  {formatNumber(income, 0)}
                </span>
              </dd>
            </div>
          </dl>
          {tot.missingCost > 0 && (
            <p className="-mt-4 text-sm text-ink-soft">
              {fill(text.portfolio_missing_cost, { count: tot.missingCost })}
            </p>
          )}
          <p className="-mt-4 flex items-center gap-3 text-sm text-ink-soft">
            <span className="text-xs text-muted">{text.portfolio_lights}</span>
            {(["green", "yellow", "red"] as const).map((l) => (
              <span
                key={l}
                className="inline-flex items-center gap-1 tabular-nums"
              >
                <LightMark light={l} label={lightLabels[l]} size={10} />{" "}
                {lightCounts[l]}
              </span>
            ))}
          </p>

          <section aria-labelledby="allocation" className="space-y-4">
            <div className="section-title flex items-center justify-between gap-3 border-b border-rule pb-3">
              <h2 id="allocation" className="text-base font-semibold text-ink">
                {text.portfolio_pie_title}
              </h2>
              <div
                className="flex border border-rule text-xs"
                role="group"
                aria-label={text.portfolio_pie_title}
              >
                {(["holding", "industry"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={`px-3 py-1 ${view === v ? "bg-ink text-paper" : "text-ink-soft hover:bg-surface"}`}
                  >
                    {v === "holding"
                      ? text.portfolio_by_holding
                      : text.portfolio_by_industry}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid items-center gap-6 sm:grid-cols-[15rem_1fr]">
              <AllocationPie
                slices={slices}
                total={total}
                centerLabel={text.portfolio_pie_center}
              />
              <table className="w-full text-sm">
                <tbody>
                  {slices.map((sl) => (
                    <tr
                      key={sl.key}
                      className="border-b border-rule last:border-b-0"
                    >
                      <td className="w-4 py-1.5 pr-2">
                        <span
                          aria-hidden="true"
                          className="block size-2.5 rounded-sm"
                          style={{ background: sl.color }}
                        />
                      </td>
                      <td className="py-1.5 text-ink-soft">{sl.label}</td>
                      <td className="py-1.5 text-right font-medium tabular-nums text-ink">
                        {formatPercent(sl.share)}
                      </td>
                      <td className="py-1.5 pl-3 text-right tabular-nums text-muted">
                        {formatNumber(sl.value, 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <ul>
            {rows.map(({ code: c, s, lots: own, sum }) => (
              <li
                key={c}
                className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-b border-rule py-3"
              >
                <Link
                  href={
                    s.kind === "etf" ? `/etf/${s.code}/` : `/stock/${s.code}/`
                  }
                  className="min-w-0 hover:text-accent"
                >
                  <span className="mr-2 text-sm tabular-nums text-muted">
                    {s.code}
                  </span>
                  <span className="font-medium text-ink">{s.name}</span>
                </Link>
                <span className="text-right font-medium tabular-nums text-ink">
                  {formatNumber(sum.value, 0)}
                </span>
                <span className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="tabular-nums">
                    {formatNumber(sum.shares, 0)} 股 × {formatPrice(s.close)}
                  </span>
                  <span className="flex gap-1">
                    {s.lights.map((l, i) => (
                      <LightMark
                        key={i}
                        light={l}
                        label={lightLabels[l]}
                        size={9}
                      />
                    ))}
                  </span>
                  {s.valuation && <span>{zoneLabels[s.valuation.zone]}</span>}
                  {s.dividend_yield !== null && (
                    <span className="tabular-nums">
                      {formatPercent(s.dividend_yield)}
                    </span>
                  )}
                </span>
                {sum.cost !== null && (
                  <span className="col-span-2 space-y-0.5 text-sm tabular-nums text-ink-soft">
                    <span className="block">
                      {fill(text.portfolio_holding_cost, {
                        cost: formatNumber(sum.cost, 0),
                        avg: formatPrice(sum.avgCost),
                        fee: formatNumber(sum.buyFees, 0),
                      })}
                    </span>
                    <span className="block">
                      {fill(text.portfolio_holding_net, {
                        unrealized: signedNumber(sum.unrealized),
                        pct: signedPercent(
                          sum.cost ? (sum.unrealized ?? 0) / sum.cost : null,
                        ),
                        costs: formatNumber(sum.sellFee + sum.sellTax, 0),
                        net: signedNumber(sum.net),
                      })}
                    </span>
                  </span>
                )}
                <details className="col-span-2 text-xs text-muted">
                  <summary className="cursor-pointer hover:text-ink">
                    {fill(text.portfolio_lots, { count: own.length })}
                  </summary>
                  <ul className="mt-1 space-y-1">
                    {own.map((l) => {
                      const f = lotFee(l, settings);
                      return (
                        <li
                          key={l.id}
                          className="flex items-center justify-between gap-3 tabular-nums"
                        >
                          <span>
                            {l.price === null
                              ? `${formatNumber(l.shares, 0)} 股，${text.portfolio_no_price}`
                              : `${fill(text.portfolio_lot, { shares: formatNumber(l.shares, 0), price: formatPrice(l.price), fee: formatNumber(f, 0) })}（${l.fee !== null ? text.portfolio_fee_entered : text.portfolio_fee_calculated}）`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              update((lots ?? []).filter((x) => x.id !== l.id))
                            }
                            className="hover:text-poor"
                          >
                            {text.portfolio_remove_lot}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </details>
                <button
                  type="button"
                  onClick={() =>
                    update((lots ?? []).filter((x) => x.code !== c))
                  }
                  className="col-span-2 text-right text-xs text-muted hover:text-poor"
                >
                  {text.portfolio_remove}
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">
            {fill(text.portfolio_price_date, { date: priceDate })}
          </p>
          <p className="text-xs leading-relaxed text-muted">
            {text.portfolio_cost_note}
          </p>
          <p className="text-xs text-muted">
            {fill(text.portfolio_price_date, { date: priceDate })}
          </p>
        </>
      )}
    </div>
  );
}
