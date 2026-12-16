"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import StarNote, { BulbIcon } from "@/components/StarNote";
import { formatNumber, formatOneDecimal, formatPercent, formatPrice, formatSignedPercent } from "@/lib/format";
import { toCandles, type KlineFile } from "@/lib/kline/indicators";
import type { Stock } from "@/lib/types";
import { dayFacts, longFacts, shortFacts } from "@/lib/watch/levels";

type Level = "low" | "base" | "high";
const LEVELS: Level[] = ["low", "base", "high"];

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => String(values[k] ?? m));
}

/** 💡 beside a heading: the explanations of a block, folded (Vincent 2026-12-15, S8/S10). */
function Bulb({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <StarNote label={label} icon={<BulbIcon />} align="left">
      {children}
    </StarNote>
  );
}

// 當沖 / 短線 / 中長線 each in its own colour (S7)
const HORIZON_TONE = {
  day: { box: "bg-portfolio/10 ring-portfolio/30", title: "text-portfolio" },
  short: { box: "bg-market/10 ring-market/30", title: "text-market" },
  long: { box: "bg-etf/10 ring-etf/30", title: "text-etf" },
} as const;

const price = (v: number | null | undefined) => (v === null || v === undefined ? "—" : formatPrice(v));

// The watchlist card of one selected stock, top to bottom: the stock (opens its page), the three
// trading horizons with their method and reference prices, and the valuation scenarios. Facts only:
// every price is a past level, never called a place to buy or sell, and the card says so.
export default function WatchAnalysis({ code, text }: { code: string; text: Record<string, string> }) {
  const [stock, setStock] = useState<Stock | null>(null);
  const [kline, setKline] = useState<KlineFile | null>(null);
  const [failed, setFailed] = useState(false);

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

  const box = "rounded-2xl bg-paper p-4";
  return (
    <div className="space-y-3">
      <NameCard stock={stock} text={text} />
      <section className={box} aria-labelledby="wc-cycle">
        <h3 id="wc-cycle" className="flex items-center gap-1 text-base font-semibold text-ink">
          {text.wc_cycle_title}
          <Bulb label={text.wc_note_label}>
            <span className="block">{text.wc_levels_note}</span>
            <span className="mt-2 block">
              {text.horizon_day}：{text.wc_day_method}
            </span>
            <span className="block">
              {text.horizon_short}：{text.wc_short_method}
            </span>
            <span className="block">
              {text.horizon_long}：{text.wc_long_method}
            </span>
            <span className="mt-2 block">{text.wc_note}</span>
          </Bulb>
        </h3>
        <Horizons kline={kline} text={text} />
      </section>
      <section className={box} aria-labelledby="wc-scn">
        <h3 id="wc-scn" className="mb-3 flex items-center gap-1 text-base font-semibold text-ink">
          {text.watch_tab_scenario}
          <Bulb label={text.wc_note_label}>
            <span className="block">{text.scn_intro}</span>
            <span className="mt-2 block">
              {text.scn_eps_title}：{text.scn_low} {text.scn_eps_low_note}；{text.scn_base} {text.scn_eps_base_note}；{text.scn_high}{" "}
              {text.scn_eps_high_note}
            </span>
            <span className="block">
              {text.scn_pe_title}：{text.scn_low} {text.scn_pe_low_note}；{text.scn_base} {text.scn_pe_base_note}；{text.scn_high}{" "}
              {text.scn_pe_high_note}
            </span>
            <span className="mt-2 block">{text.scn_note}</span>
          </Bulb>
        </h3>
        <Scenario stock={stock} text={text} />
      </section>
    </div>
  );
}

/** 1. The stock: name, code and the latest close; the whole card opens the stock page. */
function NameCard({ stock, text }: { stock: Stock; text: Record<string, string> }) {
  const chg = stock.price?.change_pct ?? null;
  return (
    <Link
      href={`/stock/${stock.code}/`}
      className="flex items-center justify-between gap-3 rounded-2xl bg-paper p-4 transition-colors hover:bg-brand/10"
    >
      <span className="min-w-0">
        <span className="block truncate text-lg font-semibold text-ink">{stock.name}</span>
        <span className="block text-xs tabular-nums text-muted">
          {stock.code} · {stock.industry}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-3 text-right tabular-nums">
        <span>
          <span className="block text-base font-semibold text-ink">{price(stock.latest_close)}</span>
          {chg !== null && (
            <span className={`block text-xs ${chg > 0 ? "text-price-up" : chg < 0 ? "text-price-down" : "text-price-flat"}`}>
              {chg > 0 ? "▲" : chg < 0 ? "▼" : ""}
              {formatPercent(Math.abs(chg))}
            </span>
          )}
        </span>
        <span className="text-sm text-brand">
          {text.wc_open}
          <span aria-hidden="true"> ›</span>
        </span>
      </span>
    </Link>
  );
}

type Column = { key: "day" | "short" | "long"; method: string; levels: [string, number | null][] };

/** 2. 當沖 / 短線 / 中長線 side by side: the method each column uses and its reference prices. */
function Horizons({ kline, text }: { kline: KlineFile; text: Record<string, string> }) {
  const candles = useMemo(() => toCandles(kline), [kline]);
  const columns: Column[] = useMemo(() => {
    if (candles.length < 2) return [];
    const d = dayFacts(candles, kline.vwap ?? []);
    const s = shortFacts(candles);
    const l = longFacts(candles);
    return [
      { key: "day", method: text.wc_day_method, levels: [[text.wc_day_high, d.high], [text.wc_vwap, d.vwap], [text.wc_day_low, d.low]] },
      { key: "short", method: text.wc_short_method, levels: [[text.wc_high20, s.range20.high], [text.wc_ema20, s.ema20], [text.wc_low20, s.range20.low]] },
      { key: "long", method: text.wc_long_method, levels: [[text.wc_high250, l.range250.high], [text.wc_week52, l.week52], [text.wc_low250, l.range250.low]] },
    ];
  }, [candles, kline, text]);
  const last = candles[candles.length - 1];
  if (!last) return null;
  return (
    <div className="mt-2 space-y-2">
      <p className="text-xs tabular-nums text-muted">{fill(text.wc_basis_short, { date: last.date, close: formatPrice(last.close) })}</p>
      <div className="grid grid-cols-3 gap-2">
        {columns.map((c) => (
          <div key={c.key} className={`min-w-0 rounded-xl p-2.5 ring-1 ring-inset ${HORIZON_TONE[c.key].box}`}>
            <p className={`text-base font-bold ${HORIZON_TONE[c.key].title}`}>{text[`horizon_${c.key}`]}</p>
            <dl className="mt-2 space-y-2">
              {c.levels.map(([label, v]) => (
                <div key={label}>
                  <dt className="text-xs text-ink-soft">{label}</dt>
                  <dd className={`text-lg font-semibold leading-tight tabular-nums ${v === null ? "text-muted" : "text-ink"}`}>
                    {price(v)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </div>
  );
}

function Scenario({ stock, text }: { stock: Stock; text: Record<string, string> }) {
  const [eps, setEps] = useState<Level>("base");
  const [pe, setPe] = useState<Level>("base");
  const s = stock.scenarios;
  if (!s) return <p className="text-sm text-ink-soft">{text.scn_none}</p>;
  const close = stock.latest_close ?? stock.price?.close ?? null;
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
          </button>
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="space-y-4">
      {picker(text.scn_eps_title, "eps", eps, setEps)}
      {picker(text.scn_pe_title, "pe", pe, setPe)}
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
      <Custom base={s} close={close} text={text} />
      <Result eps={s.eps[eps]} pe={s.pe[pe]} close={close} text={text} />
    </div>
  );
}

/** 自訂: the reader's own EPS and P/E, prefilled with the 基準 pair. */
function Custom({ base, close, text }: { base: NonNullable<Stock["scenarios"]>; close: number | null; text: Record<string, string> }) {
  const [eps, setEps] = useState(formatOneDecimal(base.eps.base).replace(/,/g, ""));
  const [pe, setPe] = useState(formatOneDecimal(base.pe.base).replace(/,/g, ""));
  const e = Number(eps);
  const m = Number(pe);
  const ok = eps.trim() !== "" && pe.trim() !== "" && Number.isFinite(e) && Number.isFinite(m) && m > 0;
  const value = ok ? e * m : null;
  const field = "w-full rounded-lg border border-rule bg-surface px-3 py-2 text-base tabular-nums text-ink focus:border-brand focus:outline-none";
  return (
    <fieldset className="space-y-2 rounded-xl border border-rule p-3">
      <legend className="px-1 text-sm font-semibold text-ink">{text.scn_custom}</legend>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-xs text-muted">
          <span>{text.scn_custom_eps}</span>
          <input inputMode="decimal" value={eps} onChange={(ev) => setEps(ev.target.value)} className={field} />
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span>{text.scn_custom_pe}</span>
          <input inputMode="decimal" value={pe} onChange={(ev) => setPe(ev.target.value)} className={field} />
        </label>
      </div>
      <div aria-live="polite">
        {value === null ? (
          <p className="text-xs text-muted">{text.scn_custom_invalid}</p>
        ) : (
          <Result eps={e} pe={m} close={close} text={text} small />
        )}
      </div>
    </fieldset>
  );
}


/** The scenario price sentence in large type (S9), e.g. 8.9 元 × 20.5 倍 = 情境股價 182 元. */
function Result({ eps, pe, close, text, small = false }: { eps: number; pe: number; close: number | null; text: Record<string, string>; small?: boolean }) {
  const value = eps * pe;
  return (
    <div className={small ? "" : "rounded-xl bg-brand/10 px-4 py-4"} aria-live="polite">
      <p className={`font-semibold tabular-nums text-ink ${small ? "text-lg" : "text-2xl leading-snug"}`}>
        {fill(text.scn_result, { eps: small ? formatNumber(eps, 2) : formatOneDecimal(eps), pe: formatOneDecimal(pe), price: formatNumber(value, 0) })}
      </p>
      {close !== null && (
        <p className="mt-1 text-sm tabular-nums text-ink-soft">
          {fill(text.scn_vs_close, { close: formatPrice(close), diff: formatSignedPercent(value / close - 1) })}
        </p>
      )}
    </div>
  );
}
