"use client";

import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  createChart,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";

import StarNote from "@/components/StarNote";
import { formatNumber, formatPrice } from "@/lib/format";
import {
  aggregate,
  atr,
  bias,
  bollinger,
  cci,
  dmi,
  kd,
  macd,
  momentum,
  obv,
  psy,
  rsi,
  sma,
  toCandles,
  williamsR,
  type Candle,
  type KlineFile,
  type Period,
} from "@/lib/kline/indicators";

const PERIODS: Period[] = ["day", "week", "month"];
export const INDICATORS = [
  "vol", "obv", "kd", "macd", "rsi", "dmi", "foreign", "bias", "wr", "cci", "atr", "mtm", "psy",
] as const;
type Indicator = (typeof INDICATORS)[number];
const DEFAULT_PANES: [Indicator, Indicator] = ["vol", "obv"];
const PANES_KEY = "hyper:kline-panes";
const OVERLAY_KEY = "hyper:kline-overlay";
const MA_DAYS = [5, 10, 20] as const;
const OVERLAYS = ["ma", "boll"] as const;
type Overlay = (typeof OVERLAYS)[number];
const LINE_VARS = ["--color-portfolio", "--color-market", "--color-etf"] as const;
// candles in view when the chart opens; the reader can pan and pinch for more
const VISIBLE: Record<Period, number> = { day: 120, week: 104, month: 72 };
const PRICE_H = 260;
const PANE_H = 96;

interface Colors {
  up: string;
  down: string;
  ink: string;
  muted: string;
  rule: string;
  surface: string;
  lines: [string, string, string];
}

function readColors(): Colors {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    up: v("--color-price-up"),
    down: v("--color-price-down"),
    ink: v("--color-ink"),
    muted: v("--color-muted"),
    rule: v("--color-rule"),
    surface: v("--color-surface"),
    lines: [v("--color-portfolio"), v("--color-market"), v("--color-etf")],
  };
}

type Line = { name: string; values: (number | null)[]; kind: "line" | "bar"; color?: number };

/** The series of one indicator pane, aligned with the candles. */
function indicatorLines(id: Indicator, c: Candle[]): Line[] {
  const close = c.map((x) => x.close);
  switch (id) {
    case "vol":
      return [
        { name: "", values: c.map((x) => x.volume), kind: "bar" },
        { name: "MA5", values: sma(c.map((x) => x.volume), 5), kind: "line", color: 0 },
      ];
    case "obv":
      return [{ name: "OBV", values: obv(c), kind: "line", color: 1 }];
    case "kd": {
      const r = kd(c);
      return [
        { name: "K", values: r.k, kind: "line", color: 0 },
        { name: "D", values: r.d, kind: "line", color: 1 },
      ];
    }
    case "macd": {
      const r = macd(close);
      return [
        { name: "OSC", values: r.hist, kind: "bar" },
        { name: "DIF", values: r.dif, kind: "line", color: 0 },
        { name: "MACD", values: r.signal, kind: "line", color: 1 },
      ];
    }
    case "rsi":
      return [
        { name: "RSI6", values: rsi(close, 6), kind: "line", color: 0 },
        { name: "RSI12", values: rsi(close, 12), kind: "line", color: 1 },
      ];
    case "dmi": {
      const r = dmi(c);
      return [
        { name: "+DI", values: r.plus, kind: "line", color: 0 },
        { name: "−DI", values: r.minus, kind: "line", color: 1 },
        { name: "ADX", values: r.adx, kind: "line", color: 2 },
      ];
    }
    case "foreign":
      return [{ name: "", values: c.map((x) => x.foreign), kind: "bar" }];
    case "bias":
      return [
        { name: "BIAS10", values: bias(close, 10), kind: "line", color: 0 },
        { name: "BIAS20", values: bias(close, 20), kind: "line", color: 1 },
      ];
    case "wr":
      return [{ name: "%R14", values: williamsR(c, 14), kind: "line", color: 0 }];
    case "cci":
      return [{ name: "CCI20", values: cci(c, 20), kind: "line", color: 1 }];
    case "atr":
      return [{ name: "ATR14", values: atr(c, 14), kind: "line", color: 0 }];
    case "mtm": {
      const m = momentum(close, 10);
      const first = m.findIndex((v) => v !== null);
      const avg: (number | null)[] = m.map(() => null);
      if (first >= 0) sma(m.slice(first) as number[], 10).forEach((v, j) => (avg[first + j] = v));
      return [
        { name: "MTM10", values: m, kind: "line", color: 0 },
        { name: "MA10", values: avg, kind: "line", color: 1 },
      ];
    }
    case "psy":
      return [{ name: "PSY12", values: psy(close, 12), kind: "line", color: 0 }];
  }
}

/** The lines drawn over the candles: three moving averages, or the Bollinger bands. */
function overlayLines(o: Overlay, close: number[]): { name: string; values: (number | null)[] }[] {
  if (o === "ma") return MA_DAYS.map((n) => ({ name: `MA${n}`, values: sma(close, n) }));
  const b = bollinger(close, 20, 2);
  return [
    { name: "UB", values: b.upper },
    { name: "MB20", values: b.mid },
    { name: "LB", values: b.lower },
  ];
}

function loadPanes(): [Indicator, Indicator] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(PANES_KEY) ?? "null");
    if (Array.isArray(v) && v.length === 2 && v.every((x) => (INDICATORS as readonly string[]).includes(x)))
      return v as [Indicator, Indicator];
  } catch {
    // storage blocked or malformed: defaults
  }
  return DEFAULT_PANES;
}

function tickFormat(price: number): { precision: number; minMove: number } {
  return price >= 500 ? { precision: 0, minMove: 1 } : price >= 50 ? { precision: 1, minMove: 0.1 } : { precision: 2, minMove: 0.01 };
}

const fmt = (v: number | null | undefined, digits: 0 | 2 = 2) =>
  v === null || v === undefined ? "—" : formatNumber(v, digits);

// Daily, weekly or monthly candles with 5/10/20 moving averages (or Bollinger bands) and two
// indicator panes below, each changeable from a picker. Data: web/public/data/kline/{code}.json,
// fetched on mount (the TAIEX file has turnover and foreign net buy in 億元 instead of lots).
export default function KChart({ code, text, foreignDays }: { code: string; text: Record<string, string>; foreignDays: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<KlineFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useState<Period>("day");
  const [panes, setPanes] = useState<[Indicator, Indicator]>(DEFAULT_PANES);
  const [overlay, setOverlay] = useState<Overlay>("ma");
  const [picking, setPicking] = useState<0 | 1 | null>(null);
  // candle index under the crosshair (null: the last one)
  const [hover, setHover] = useState<number | null>(null);
  const [theme, setTheme] = useState(0);
  const [tops, setTops] = useState<[number, number]>([PRICE_H, PRICE_H + PANE_H]);

  useEffect(() => {
    setPanes(loadPanes());
    try {
      const o = localStorage.getItem(OVERLAY_KEY);
      if (o === "ma" || o === "boll") setOverlay(o);
    } catch {
      // storage blocked: moving averages
    }
  }, []);

  useEffect(() => {
    let live = true;
    fetch(`/data/kline/${code}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((f: KlineFile) => live && setFile(f))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [code]);

  // redraw in the new colours when the theme changes
  useEffect(() => {
    const bump = () => setTheme((n) => n + 1);
    const obs = new MutationObserver(bump);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", bump);
    return () => {
      obs.disconnect();
      mq.removeEventListener("change", bump);
    };
  }, []);

  const candles = useMemo(() => (file ? aggregate(toCandles(file), period) : []), [file, period]);
  const ma = useMemo(() => overlayLines(overlay, candles.map((c) => c.close)), [overlay, candles]);
  const paneLines = useMemo(() => panes.map((p) => indicatorLines(p, candles)), [panes, candles]);

  useEffect(() => {
    const el = box.current;
    if (!el || candles.length === 0) return;
    const col = readColors();
    const chart: IChartApi = createChart(el, {
      width: el.clientWidth,
      height: PRICE_H + 2 * PANE_H,
      layout: {
        background: { type: ColorType.Solid, color: col.surface },
        textColor: col.muted,
        fontSize: 11,
        panes: { separatorColor: col.rule, enableResize: false },
        attributionLogo: false,
      },
      grid: { vertLines: { visible: false }, horzLines: { color: col.rule } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, rightOffset: 2 },
      crosshair: { mode: CrosshairMode.Magnet },
      handleScroll: { vertTouchDrag: false },
      localization: { locale: "zh-TW", dateFormat: "yyyy-MM-dd" },
    });
    const time = (i: number) => candles[i].date as Time;
    const candle = chart.addSeries(CandlestickSeries, {
      upColor: col.up,
      downColor: col.down,
      borderUpColor: col.up,
      borderDownColor: col.down,
      wickUpColor: col.up,
      wickDownColor: col.down,
      priceLineVisible: false,
      // decimals as on the exchange's tick sizes: none from NT$500, one from NT$50
      priceFormat: { type: "price", ...tickFormat(candles[candles.length - 1].close) },
    });
    candle.setData(candles.map((c, i) => ({ time: time(i), open: c.open, high: c.high, low: c.low, close: c.close })));
    ma.forEach(({ values }, k) => {
      const s = chart.addSeries(LineSeries, {
        color: col.lines[k],
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      s.setData(values.flatMap((v, i) => (v === null ? [] : [{ time: time(i), value: v }])));
    });
    paneLines.forEach((lines, p) => {
      for (const line of lines) {
        const data = line.values.flatMap((v, i) => (v === null ? [] : [{ i, v }]));
        if (line.kind === "bar") {
          const s = chart.addSeries(
            HistogramSeries,
            { priceLineVisible: false, lastValueVisible: false, priceFormat: { type: "volume" } },
            p + 1,
          );
          s.setData(
            data.map(({ i, v }) => ({
              time: time(i),
              value: v,
              // volume: by the candle's direction; net buying and MACD: by sign
              color:
                panes[p] === "vol"
                  ? candles[i].close >= candles[i].open
                    ? col.up
                    : col.down
                  : v >= 0
                    ? col.up
                    : col.down,
            })),
          );
        } else {
          const s = chart.addSeries(
            LineSeries,
            {
              color: col.lines[line.color ?? 0],
              lineWidth: 1,
              priceLineVisible: false,
              lastValueVisible: false,
              crosshairMarkerVisible: false,
              ...(code !== "TAIEX" && (panes[p] === "vol" || panes[p] === "obv")
                ? { priceFormat: { type: "volume" as const } }
                : {}),
            },
            p + 1,
          );
          s.setData(data.map(({ i, v }) => ({ time: time(i), value: v })));
        }
      }
    });
    chart.panes().forEach((pane, i) => pane.setStretchFactor(i === 0 ? PRICE_H : PANE_H));
    // the pane labels sit at the top of each indicator pane, measured once laid out
    const frame = requestAnimationFrame(() => {
      const h = chart.panes().map((pane) => pane.getHeight());
      setTops([h[0] + 1, h[0] + h[1] + 2]);
    });
    const n = candles.length;
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - VISIBLE[period]), to: n + 1 });

    const byDate = new Map(candles.map((c, i) => [c.date, i]));
    chart.subscribeCrosshairMove((param) => {
      const t = param.time;
      const key = typeof t === "string" ? t : t && typeof t === "object" ? `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}` : null;
      setHover(key ? (byDate.get(key) ?? null) : null);
    });
    const resize = new ResizeObserver(() => chart.applyOptions({ width: el.clientWidth }));
    resize.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      chart.remove();
    };
  }, [candles, code, ma, paneLines, panes, period, theme]);

  const chooseOverlay = (o: Overlay) => {
    setOverlay(o);
    try {
      localStorage.setItem(OVERLAY_KEY, o);
    } catch {
      // the choice still applies for this visit
    }
  };

  const choose = (p: 0 | 1, id: Indicator) => {
    const next: [Indicator, Indicator] = p === 0 ? [id, panes[1]] : [panes[0], id];
    setPanes(next);
    setPicking(null);
    try {
      localStorage.setItem(PANES_KEY, JSON.stringify(next));
    } catch {
      // the choice still applies for this visit
    }
  };

  useEffect(() => {
    if (picking === null) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPicking(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [picking]);

  const at = hover ?? candles.length - 1;
  const cur = candles[at];
  const tab = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm transition-colors ${active ? "bg-navy font-semibold text-white" : "text-ink-soft hover:text-ink"}`;

  if (failed) return <p className="text-sm text-ink-soft">{text.kline_error}</p>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label={text.kline_period_label} className="inline-flex gap-1 rounded-xl bg-paper p-1">
          {PERIODS.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={period === p} onClick={() => setPeriod(p)} className={tab(period === p)}>
              {text[`kline_${p}`]}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label={text.kline_overlay_label} className="inline-flex gap-1 rounded-xl bg-paper p-1">
          {OVERLAYS.map((o) => (
            <button key={o} type="button" role="radio" aria-checked={overlay === o} onClick={() => chooseOverlay(o)} className={tab(overlay === o)}>
              {text[`kline_overlay_${o}`]}
            </button>
          ))}
        </div>
      </div>
      {cur && (
        <div className="space-y-0.5 text-xs tabular-nums">
          <p className="flex flex-wrap gap-x-3 text-muted">
            <span>{cur.date}</span>
            {text.kline_ohlc
              .replace("{open}", formatPrice(cur.open))
              .replace("{high}", formatPrice(cur.high))
              .replace("{low}", formatPrice(cur.low))
              .replace("{close}", formatPrice(cur.close))}
          </p>
          <p className="flex flex-wrap gap-x-3">
            {ma.map((l, k) =>
              l.values[at] === null || l.values[at] === undefined ? null : (
                <span key={l.name} style={{ color: `var(${LINE_VARS[k]})` }}>
                  {l.name} {formatPrice(l.values[at]!)}
                </span>
              ),
            )}
          </p>
        </div>
      )}
      <div className="relative">
        {!file && <p className="flex h-40 items-center justify-center text-sm text-muted">{text.kline_loading}</p>}
        <div ref={box} className="w-full" />
        {file &&
          panes.map((id, p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPicking(p as 0 | 1)}
              aria-label={`${text[`kline_ind_${id}`]}，${text.kline_change}`}
              className="absolute left-0 z-10 flex max-w-[85%] flex-wrap items-center gap-x-2 rounded-md bg-surface/75 px-1.5 py-0.5 text-left text-xs tabular-nums"
              style={{ top: tops[p] + 2 }}
            >
              <span className="font-semibold text-ink">
                {text[`kline_ind_${id}`]}
                <span aria-hidden="true" className="ml-0.5 text-muted">▾</span>
              </span>
              {paneLines[p].map((l, k) =>
                l.kind === "line" ? (
                  <span key={k} style={{ color: `var(${LINE_VARS[l.color ?? 0]})` }}>
                    {l.name} {fmt(l.values[at], id === "vol" || id === "obv" ? 0 : 2)}
                  </span>
                ) : (
                  <span key={k} className="text-ink-soft">
                    {l.name && `${l.name} `}
                    {fmt(l.values[at], id === "macd" || code === "TAIEX" ? 2 : 0)}
                  </span>
                ),
              )}
            </button>
          ))}
      </div>
      <StarNote label={text.kline_note_label}>
        <span className="block">{text.kline_note.replace("{days}", String(foreignDays))}</span>
      </StarNote>

      {picking !== null && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setPicking(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="kline-pick-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:rounded-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 id="kline-pick-title" className="font-semibold text-ink">
                {text.kline_pick_title.replace("{n}", String(picking + 1))}
              </h3>
              <button type="button" onClick={() => setPicking(null)} className="rounded-full px-3 py-1 text-sm text-ink-soft hover:text-ink">
                {text.kline_close}
              </button>
            </div>
            <ul className="space-y-2">
              {INDICATORS.map((id) => (
                <li key={id}>
                  <button
                    type="button"
                    autoFocus={panes[picking] === id}
                    aria-pressed={panes[picking] === id}
                    onClick={() => choose(picking, id)}
                    className={`w-full rounded-xl border px-4 py-3 text-left transition-colors ${panes[picking] === id ? "border-brand bg-brand/10" : "border-rule hover:border-brand"}`}
                  >
                    <span className="block text-sm font-semibold text-ink">{text[`kline_ind_${id}`]}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">{text[`kline_desc_${id}`]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
