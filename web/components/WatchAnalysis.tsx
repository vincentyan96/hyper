"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { formatNumber, formatOneDecimal, formatPercent, formatPrice, formatSignedPercent } from "@/lib/format";
import { toCandles, type KlineFile } from "@/lib/kline/indicators";
import type { Stock } from "@/lib/types";
import { dayFacts, longFacts, nextReportDeadline, shortFacts } from "@/lib/watch/levels";

type Horizon = "day" | "short" | "long";
type Level = "low" | "base" | "high";
const LEVELS: Level[] = ["low", "base", "high"];
const CHART_DAYS = 60;
// colours of the reference lines on the chart, in row order
const LINE_COLORS = ["var(--color-market)", "var(--color-portfolio)", "var(--color-etf)", "var(--color-stock)", "var(--color-gold)"];

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => String(values[k] ?? m));
}

const price = (v: number | null | undefined) => (v === null || v === undefined ? "—" : formatPrice(v));
const num = (v: number | null | undefined) => (v === null || v === undefined ? "—" : formatNumber(v, 2));

// The watchlist's analysis of one selected stock: valuation scenarios (EPS × P/E the reader picks)
// and reference price levels for the day / short / long-term view. Facts only: no level is
// called a place to buy or sell, and the page says so.
export default function WatchAnalysis({ code, horizon, text }: { code: string; horizon: Horizon; text: Record<string, string> }) {
  const [stock, setStock] = useState<Stock | null>(null);
  const [kline, setKline] = useState<KlineFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<"scenario" | "levels">("scenario");

  useEffect(() => {
    let live = true;
    setStock(null);
    setKline(null);
    setFailed(false);
    const get = (path: string) => fetch(path).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
    Promise.all([get(`/data/${code}.json`), get(`/data/kline/${code}.json`)])
      .then(([s, k]) => {
        if (!live) return;
        setStock(s as Stock);
        setKline(k as KlineFile);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [code]);

  if (failed) return <p className="text-sm text-ink-soft">{text.watch_error}</p>;
  if (!stock || !kline) return <p className="py-6 text-center text-sm text-muted">{text.watch_loading}</p>;

  const tabCls = (on: boolean) =>
    `flex-1 rounded-lg py-2 text-sm transition-colors ${on ? "bg-navy font-semibold text-white" : "text-ink-soft hover:text-ink"}`;
  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink">
          {stock.name} <span className="text-sm font-normal tabular-nums text-muted">{stock.code}</span>
        </h2>
        <Link href={`/stock/${stock.code}/`} className="text-sm text-brand hover:underline">
          {text.watch_open_stock} →
        </Link>
      </div>
      <div role="tablist" className="flex gap-1 rounded-xl bg-paper p-1">
        {(["scenario", "levels"] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className={tabCls(tab === v)}>
            {text[`watch_tab_${v}`]}
          </button>
        ))}
      </div>
      {tab === "scenario" ? <Scenario stock={stock} text={text} /> : <Levels stock={stock} kline={kline} horizon={horizon} text={text} />}
    </div>
  );
}

function Scenario({ stock, text }: { stock: Stock; text: Record<string, string> }) {
  const [eps, setEps] = useState<Level>("base");
  const [pe, setPe] = useState<Level>("base");
  const s = stock.scenarios;
  if (!s) return <p className="text-sm text-ink-soft">{text.scn_none}</p>;
  const close = stock.latest_close ?? stock.price?.close ?? null;
  const value = s.eps[eps] * s.pe[pe];
  const chip = (on: boolean) =>
    `rounded-xl border px-2 py-2 text-center transition-colors ${on ? "border-brand bg-brand/10" : "border-rule bg-surface hover:border-brand"}`;
  const picker = (title: string, kind: "eps" | "pe", sel: Level, set: (l: Level) => void) => (
    <fieldset className="space-y-1.5">
      <legend className="text-xs text-muted">{title}</legend>
      <div className="grid grid-cols-3 gap-2">
        {LEVELS.map((l) => (
          <button key={l} type="button" aria-pressed={sel === l} onClick={() => set(l)} className={chip(sel === l)}>
            <span className="block text-xs text-ink-soft">{text[`scn_${l}`]}</span>
            <span className="block text-base font-semibold tabular-nums text-ink">{formatOneDecimal(s[kind][l])}</span>
            <span className="block text-[12px] leading-snug text-muted">{text[`scn_${kind}_${l}_note`]}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-ink-soft">{text.scn_intro}</p>
      {picker(text.scn_eps_title, "eps", eps, setEps)}
      {picker(text.scn_pe_title, "pe", pe, setPe)}
      <div className="rounded-xl bg-paper px-4 py-3" aria-live="polite">
        <p className="text-sm tabular-nums text-ink">
          {fill(text.scn_result, { eps: formatOneDecimal(s.eps[eps]), pe: formatOneDecimal(s.pe[pe]), price: formatNumber(value, 0) })}
        </p>
        {close !== null && (
          <p className="mt-1 text-xs tabular-nums text-muted">
            {fill(text.scn_vs_close, { close: formatPrice(close), diff: formatSignedPercent(value / close - 1) })}
          </p>
        )}
      </div>
      <div>
        <h3 className="text-xs text-muted">{text.scn_matrix_title}</h3>
        <table className="mt-1 w-full text-sm tabular-nums">
          <thead>
            <tr className="text-xs text-muted">
              <th className="py-1.5 text-left font-normal">EPS ＼ 本益比</th>
              {LEVELS.map((l) => (
                <th key={l} className="py-1.5 text-right font-normal">
                  {text[`scn_${l}`]} {formatOneDecimal(s.pe[l])}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LEVELS.map((e) => (
              <tr key={e} className="border-t border-rule">
                <th scope="row" className="py-1.5 text-left font-normal text-ink-soft">
                  {text[`scn_${e}`]} {formatOneDecimal(s.eps[e])}
                </th>
                {LEVELS.map((p) => (
                  <td key={p} className={`py-1.5 text-right ${e === eps && p === pe ? "font-semibold text-brand" : "text-ink"}`}>
                    {formatNumber(s.eps[e] * s.pe[p], 0)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-relaxed text-muted">{text.scn_note}</p>
    </div>
  );
}

type Row = { label: string; value: string; line?: number[] };

function Levels({ stock, kline, horizon, text }: { stock: Stock; kline: KlineFile; horizon: Horizon; text: Record<string, string> }) {
  const candles = useMemo(() => toCandles(kline), [kline]);
  const rows: Row[] = useMemo(() => {
    if (candles.length < 2) return [];
    if (horizon === "day") {
      const f = dayFacts(candles, kline.vwap ?? []);
      const news = stock.news?.[0];
      return [
        { label: text.lv_day_high, value: price(f.high), line: [f.high] },
        { label: text.lv_day_low, value: price(f.low), line: [f.low] },
        { label: text.lv_day_close, value: price(f.close) },
        { label: text.lv_vwap, value: price(f.vwap), line: f.vwap === null ? [] : [f.vwap] },
        { label: text.lv_atr, value: price(f.atr) },
        { label: text.lv_volume_ratio, value: f.volumeRatio === null ? "—" : `${formatOneDecimal(f.volumeRatio)} 倍` },
        { label: text.lv_gap, value: formatSignedPercent(f.gap) },
        { label: text.lv_tick, value: `${f.tick} 元（${formatPercent(f.tick / f.close)}）` },
        { label: text.lv_cost, value: `${(f.cost * 100).toFixed(3)}%` },
        { label: text.lv_news, value: news ? `${news.date} ${news.subject}` : text.lv_news_none },
      ];
    }
    if (horizon === "short") {
      const f = shortFacts(candles);
      const gap = f.gap
        ? fill(text[f.gap.kind === "up" ? "lv_gap_up" : "lv_gap_down"], { date: f.gap.date, from: formatPrice(f.gap.from), to: formatPrice(f.gap.to) })
        : text.lv_gap_none;
      const rel = stock.relative;
      const g = stock.group_risk;
      return [
        { label: text.lv_ema, value: `${price(f.ema20)} ／ ${price(f.ema50)}`, line: [f.ema20, f.ema50].filter((v): v is number => v !== null) },
        { label: text.lv_range20, value: `${price(f.range20.high)} ／ ${price(f.range20.low)}`, line: [f.range20.high, f.range20.low] },
        { label: text.lv_range60, value: `${price(f.range60.high)} ／ ${price(f.range60.low)}`, line: [f.range60.high, f.range60.low] },
        { label: text.lv_macd, value: `${num(f.dif)} ／ ${num(f.signal)} ／ ${num(f.hist)}` },
        { label: text.lv_rsi, value: num(f.rsi14) },
        { label: text.lv_adx, value: `${num(f.adx)}（${num(f.plusDi)} ／ ${num(f.minusDi)}）` },
        { label: text.lv_atr, value: price(f.atr) },
        { label: text.lv_rel_market, value: `${formatSignedPercent(rel?.["20"])} ／ ${formatSignedPercent(rel?.["60"])}` },
        {
          label: text.lv_rel_group,
          value: g && g.return_250 !== null && g.return_250_median !== null ? `${formatSignedPercent(g.return_250 - g.return_250_median)}（${g.name}）` : "—",
        },
        { label: text.lv_gap_title, value: gap, line: f.gap ? [f.gap.from, f.gap.to] : [] },
      ];
    }
    const f = longFacts(candles);
    const growth = stock.health.find((h) => h.dimension === "growth")?.values;
    const next = stock.dividends.next;
    return [
      {
        label: text.lv_week,
        value: `${price(f.week13)} ／ ${price(f.week26)} ／ ${price(f.week52)}`,
        line: [f.week26, f.week52].filter((v): v is number => v !== null),
      },
      { label: text.lv_month, value: `${price(f.month12)} ／ ${price(f.month24)}`, line: f.month12 === null ? [] : [f.month12] },
      { label: text.lv_range250, value: `${price(f.range250.high)} ／ ${price(f.range250.low)}` },
      {
        label: text.lv_fund,
        value: growth ? `${formatSignedPercent(growth.revenue_yoy)} ／ ${growth.eps_ttm == null ? "—" : `${formatNumber(growth.eps_ttm, 2)} 元`}` : "—",
      },
      { label: text.lv_val, value: stock.valuation.summary },
      { label: text.lv_peers, value: stock.peer_table_group ?? stock.industry },
      { label: text.lv_next_report, value: nextReportDeadline(stock.as_of) },
      { label: text.lv_ex_div, value: next ? `${next.ex_date}${next.cash ? `（現金 ${formatNumber(next.cash, 2)} 元）` : ""}` : text.lv_ex_div_none },
      { label: text.lv_scn_link, value: "" },
    ];
  }, [candles, kline, horizon, stock, text]);

  const last = candles[candles.length - 1];
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-paper px-3 py-2 text-xs leading-relaxed text-ink-soft">
        {fill(text.lv_basis, { date: last?.date ?? "—" })}
        <span className="block font-medium text-ink">{text.lv_disclaimer}</span>
      </p>
      <LevelChart candles={candles.slice(-CHART_DAYS)} rows={rows} label={text.lv_chart} />
      <dl>
        {rows.map((r, i) => (
          <div key={r.label} className="flex items-baseline justify-between gap-4 border-b border-rule py-2.5 last:border-b-0">
            <dt className="flex min-w-[7.5rem] items-center gap-1.5 text-sm text-ink-soft">
              {r.line && r.line.length > 0 && (
                <span aria-hidden="true" className="inline-block h-0.5 w-3" style={{ background: LINE_COLORS[lineIndex(rows, i) % LINE_COLORS.length] }} />
              )}
              {r.label}
            </dt>
            {r.value && <dd className="text-right text-sm tabular-nums text-ink">{r.value}</dd>}
          </div>
        ))}
      </dl>
      {horizon === "day" && <p className="text-xs leading-relaxed text-muted">{text.lv_day_note}</p>}
    </div>
  );
}

/** Position of row i among the rows that draw lines (so colours match chart and legend). */
function lineIndex(rows: Row[], i: number): number {
  return rows.slice(0, i).filter((r) => r.line && r.line.length > 0).length;
}

function LevelChart({ candles, rows, label }: { candles: { close: number; high: number; low: number }[]; rows: Row[]; label: string }) {
  if (candles.length < 2) return null;
  const lines = rows.flatMap((r, i) => (r.line ?? []).map((v) => ({ v, color: LINE_COLORS[lineIndex(rows, i) % LINE_COLORS.length] })));
  const values = [...candles.map((c) => c.close), ...lines.map((l) => l.v)];
  const hi = Math.max(...values);
  const lo = Math.min(...values);
  const pad = (hi - lo) * 0.06 || 1;
  const W = 300;
  const H = 140;
  const y = (v: number) => ((hi + pad - v) / (hi - lo + 2 * pad)) * H;
  const path = candles.map((c, i) => `${((i / (candles.length - 1)) * W).toFixed(1)},${y(c.close).toFixed(1)}`).join(" ");
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-36 w-full" role="img" aria-label={label}>
        {lines.map((l, i) => (
          <line key={i} x1="0" x2={W} y1={y(l.v)} y2={y(l.v)} stroke={l.color} strokeWidth="1" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
        ))}
        <polyline points={path} fill="none" stroke="var(--color-ink)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="mt-1 flex justify-between text-xs tabular-nums text-muted">
        <span>{label}</span>
        <span>
          {formatPrice(lo)} – {formatPrice(hi)}
        </span>
      </figcaption>
    </figure>
  );
}

