"use client";

import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type Time,
} from "lightweight-charts";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import StarNote from "@/components/StarNote";
import { formatNumber, formatPrice } from "@/lib/format";
import {
  aggregate,
  atr,
  bias,
  bollinger,
  cci,
  direction,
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
type Variant = "stock" | "index";
// indicator panes, each picked from every indicator: volume and MACD on the stock page (Vincent
// 2026-12-17), one pane on the index page
const PANE_KEY: Record<Variant, string> = { stock: "hyper:kline-panes", index: "hyper:index-kline-pane" };
const DEFAULT_PANES: Record<Variant, Indicator[]> = { stock: ["vol", "macd"], index: ["macd"] };
const OVERLAY_KEY = "hyper:kline-overlay";
const MA_DAYS = [5, 10, 20] as const;
const OVERLAYS = ["ma", "boll"] as const;
type Overlay = (typeof OVERLAYS)[number];
const LINE_VARS = ["--color-portfolio", "--color-market", "--color-etf"] as const;
// candles in view when the chart opens; the reader can pan and pinch for more
const VISIBLE: Record<Period, number> = { day: 120, week: 104, month: 72 };
const PRICE_H = 260;
const PANE_H = 160;
// room above each indicator pane's data for the label row, as a share of the pane height
const PANE_TOP_MARGIN = 0.24;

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

interface Line {
  /** label name including parameters, e.g. DIF12-26 */
  name: string;
  values: (number | null)[];
  kind: "line" | "bar";
  color?: number;
  digits?: 0 | 2;
  /** unit after the value (億, %) */
  unit?: string;
  /** show + on positive values */
  signed?: boolean;
}

interface Pane {
  lines: Line[];
  /** dashed reference levels (RSI 20/50/80, BIAS 0) */
  refs?: number[];
  /** "lots" or "億" axis formatting without decimals */
  volume?: boolean;
}

/** Bars coloured red on up days or positive values, green otherwise. */
function barUp(id: Indicator, variant: Variant, c: Candle[], i: number, v: number): boolean {
  if (id !== "vol") return v >= 0;
  // index volume follows the close against the previous close; stock volume the candle body
  if (variant === "index") return i === 0 || c[i].close >= c[i - 1].close;
  return c[i].close >= c[i].open;
}

/** The index page's panes: index files carry turnover and foreign net buy in 億元. */
function indexPane(id: Indicator, c: Candle[]): Pane {
  const close = c.map((x) => x.close);
  switch (id) {
    case "vol": {
      const v = c.map((x) => x.volume);
      return {
        volume: true,
        lines: [
          { name: "5T", values: sma(v, 5), kind: "line", color: 0, digits: 0, unit: "億" },
          { name: "10T", values: sma(v, 10), kind: "line", color: 1, digits: 0, unit: "億" },
          { name: "VOL", values: v, kind: "bar", digits: 0, unit: "億" },
        ],
      };
    }
    case "obv": {
      const o = obv(c);
      return {
        volume: true,
        lines: [
          { name: "OBV", values: o, kind: "line", color: 0, digits: 0, unit: "億" },
          { name: "MA30", values: sma(o, 30), kind: "line", color: 1, digits: 0, unit: "億" },
          { name: "MA60", values: sma(o, 60), kind: "line", color: 2, digits: 0, unit: "億" },
        ],
      };
    }
    case "rsi":
      return {
        refs: [20, 50, 80],
        lines: [
          { name: "RSI5", values: rsi(close, 5), kind: "line", color: 0 },
          { name: "RSI10", values: rsi(close, 10), kind: "line", color: 1 },
        ],
      };
    case "bias":
      return {
        refs: [0],
        lines: [5, 10, 20].map((n, k) => ({ name: `BIAS${n}`, values: bias(close, n), kind: "line" as const, color: k, unit: "%" })),
      };
    case "foreign":
      return {
        lines: [{ name: "", values: c.map((x) => x.foreign), kind: "bar", digits: 0, unit: "億", signed: true }],
      };
    default:
      return stockPane(id, c);
  }
}

/** The stock page's panes (volume and OBV in lots, foreign net buy in lots). */
function stockPane(id: Indicator, c: Candle[]): Pane {
  const close = c.map((x) => x.close);
  switch (id) {
    case "vol":
      return {
        volume: true,
        lines: [
          { name: "MA5", values: sma(c.map((x) => x.volume), 5), kind: "line", color: 0, digits: 0 },
          { name: "VOL", values: c.map((x) => x.volume), kind: "bar", digits: 0 },
        ],
      };
    case "obv":
      return { volume: true, lines: [{ name: "OBV", values: obv(c), kind: "line", color: 0, digits: 0 }] };
    case "kd": {
      const r = kd(c);
      return {
        lines: [
          { name: "K9", values: r.k, kind: "line", color: 0 },
          { name: "D9", values: r.d, kind: "line", color: 1 },
        ],
      };
    }
    case "macd": {
      const r = macd(close);
      return {
        refs: [0],
        lines: [
          { name: "DIF12-26", values: r.dif, kind: "line", color: 0 },
          { name: "MACD9", values: r.signal, kind: "line", color: 1 },
          { name: "OSC", values: r.hist, kind: "bar" },
        ],
      };
    }
    case "rsi":
      return {
        refs: [20, 50, 80],
        lines: [
          { name: "RSI6", values: rsi(close, 6), kind: "line", color: 0 },
          { name: "RSI12", values: rsi(close, 12), kind: "line", color: 1 },
        ],
      };
    case "dmi": {
      const r = dmi(c);
      return {
        lines: [
          { name: "+DI14", values: r.plus, kind: "line", color: 0 },
          { name: "−DI14", values: r.minus, kind: "line", color: 1 },
          { name: "ADX14", values: r.adx, kind: "line", color: 2 },
        ],
      };
    }
    case "foreign":
      return { lines: [{ name: "", values: c.map((x) => x.foreign), kind: "bar", digits: 0, signed: true }] };
    case "bias":
      return {
        refs: [0],
        lines: [
          { name: "BIAS10", values: bias(close, 10), kind: "line", color: 0, unit: "%" },
          { name: "BIAS20", values: bias(close, 20), kind: "line", color: 1, unit: "%" },
        ],
      };
    case "wr":
      return { lines: [{ name: "%R14", values: williamsR(c, 14), kind: "line", color: 0 }] };
    case "cci":
      return { lines: [{ name: "CCI20", values: cci(c, 20), kind: "line", color: 0 }] };
    case "atr":
      return { lines: [{ name: "ATR14", values: atr(c, 14), kind: "line", color: 0 }] };
    case "mtm": {
      const m = momentum(close, 10);
      const first = m.findIndex((v) => v !== null);
      const avg: (number | null)[] = m.map(() => null);
      if (first >= 0) sma(m.slice(first) as number[], 10).forEach((v, j) => (avg[first + j] = v));
      return {
        refs: [0],
        lines: [
          { name: "MTM10", values: m, kind: "line", color: 0 },
          { name: "MA10", values: avg, kind: "line", color: 1 },
        ],
      };
    }
    case "psy":
      return { lines: [{ name: "PSY12", values: psy(close, 12), kind: "line", color: 0 }] };
  }
}

/** The lines drawn over the candles: three moving averages, or the Bollinger bands. */
function overlayLines(o: Overlay, close: number[], variant: Variant): { name: string; values: (number | null)[] }[] {
  if (o === "ma") return MA_DAYS.map((n) => ({ name: variant === "index" ? `${n}T` : `MA${n}`, values: sma(close, n) }));
  const b = bollinger(close, 20, 2);
  return [
    { name: "UB", values: b.upper },
    { name: "MB20", values: b.mid },
    { name: "LB", values: b.lower },
  ];
}

const isIndicator = (v: unknown): v is Indicator => INDICATORS.some((x) => x === v);

function loadPanes(variant: Variant): Indicator[] {
  const def = DEFAULT_PANES[variant];
  try {
    const raw = localStorage.getItem(PANE_KEY[variant]);
    if (raw) {
      // the index page stores one id; the stock page a JSON list
      const v: unknown = variant === "index" ? [raw] : JSON.parse(raw);
      if (Array.isArray(v) && v.length === def.length && v.every(isIndicator)) return v;
    }
  } catch {
    // storage blocked or unreadable: default
  }
  return def;
}

function savePanes(variant: Variant, panes: Indicator[]) {
  try {
    localStorage.setItem(PANE_KEY[variant], variant === "index" ? panes[0] : JSON.stringify(panes));
  } catch {
    // the choice still applies for this visit
  }
}

function tickFormat(price: number): { precision: number; minMove: number } {
  return price >= 500 ? { precision: 0, minMove: 1 } : price >= 50 ? { precision: 1, minMove: 0.1 } : { precision: 2, minMove: 0.01 };
}

/** Small ▲/▼ after a label value: change against the previous candle. */
function Arrow({ values, at, text }: { values: (number | null)[]; at: number; text: Record<string, string> }) {
  const d = direction(values, at);
  if (d === null || d === 0) return null;
  return (
    <span className="ml-0.5 text-[9px]">
      <span aria-hidden="true">{d > 0 ? "▲" : "▼"}</span>
      <span className="sr-only">{d > 0 ? text.kline_up : text.kline_down}</span>
    </span>
  );
}

function Sheet({ title, onClose, closeText, children }: { title: string; onClose: () => void; closeText: string; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const id = useId();
  return (
    <div className="view-dim fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[80vh] w-full max-w-md sheet-in overflow-y-auto rounded-t-3xl bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:rounded-3xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 id={id} className="font-semibold text-ink">
            {title}
          </h3>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-sm text-ink-soft hover:text-ink">
            {closeText}
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Daily, weekly or monthly candles with 5/10/20 moving averages (or Bollinger bands) and one indicator
// pane below, changeable from a picker of every indicator and explained behind ⓘ. The stock and index
// pages share the component; the index variant labels amounts in 億元. The pane shares the price
// chart's time axis, so dragging and zooming move both. Touches on the chart pan and zoom the chart
// only: the page does not scroll under a finger on the chart (touch-action: none).
// Data: web/public/data/kline/{code}.json, fetched on mount (the index files have turnover and
// foreign net buy in 億元 instead of lots).
export default function KChart({
  code,
  text,
  foreignDays,
  variant = "stock",
}: {
  code: string;
  text: Record<string, string>;
  foreignDays: number;
  variant?: Variant;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<KlineFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useState<Period>("day");
  const [panes, setPanes] = useState<Indicator[]>(DEFAULT_PANES[variant]);
  const [overlay, setOverlay] = useState<Overlay>("ma");
  const [picking, setPicking] = useState<number | null>(null);
  const [helpFor, setHelpFor] = useState<Indicator | null>(null);
  // candle index under the crosshair (null: the last one)
  const [hover, setHover] = useState<number | null>(null);
  const [theme, setTheme] = useState(0);
  const [tops, setTops] = useState<number[]>([PRICE_H]);
  const [scaleW, setScaleW] = useState(56);
  // files without foreign net buy (TPEx) leave that indicator out
  const hasForeign = !file || (file.foreign ?? []).some((v) => v !== null);
  const choices = INDICATORS.filter((id) => id !== "foreign" || hasForeign);
  // two panes share the room of one and a half, so the chart stays within a phone screen
  const paneH = panes.length > 1 ? Math.round(PANE_H * 0.75) : PANE_H;
  useEffect(() => {
    if (!hasForeign && panes.includes("foreign"))
      setPanes(panes.map((x, k) => (x === "foreign" ? DEFAULT_PANES[variant][k] : x)));
  }, [hasForeign, panes, variant]);

  useEffect(() => {
    setPanes(loadPanes(variant));
    try {
      const o = localStorage.getItem(OVERLAY_KEY);
      if (o === "ma" || o === "boll") setOverlay(o);
    } catch {
      // storage blocked: moving averages
    }
  }, [variant]);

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
  const ma = useMemo(() => overlayLines(overlay, candles.map((c) => c.close), variant), [overlay, candles, variant]);
  const paneDefs = useMemo(
    () => panes.map((p) => (variant === "index" ? indexPane(p, candles) : stockPane(p, candles))),
    [panes, candles, variant],
  );

  useEffect(() => {
    const el = box.current;
    if (!el || candles.length === 0) return;
    const col = readColors();
    const chart: IChartApi = createChart(el, {
      width: el.clientWidth,
      height: PRICE_H + panes.length * paneH,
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
    paneDefs.forEach((pane, p) => {
      // index amounts are 億元: whole numbers on the axis; stock volume abbreviated (K, M)
      const priceFormat = pane.volume
        ? variant === "index"
          ? { type: "price" as const, precision: 0, minMove: 1 }
          : { type: "volume" as const }
        : pane.lines.every((l) => l.digits === 0)
          ? { type: "price" as const, precision: 0, minMove: 1 }
          : { type: "price" as const, precision: 2, minMove: 0.01 };
      // bars first so the lines draw on top
      const ordered = [...pane.lines.filter((l) => l.kind === "bar"), ...pane.lines.filter((l) => l.kind === "line")];
      let refHost: ReturnType<typeof chart.addSeries> | null = null;
      for (const line of ordered) {
        const data = line.values.flatMap((v, i) => (v === null ? [] : [{ i, v }]));
        if (line.kind === "bar") {
          const s = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false, priceFormat }, p + 1);
          s.setData(
            data.map(({ i, v }) => ({
              time: time(i),
              value: v,
              color: barUp(panes[p], variant, candles, i, v) ? col.up : col.down,
            })),
          );
          refHost ??= s;
        } else {
          const s = chart.addSeries(
            LineSeries,
            {
              color: col.lines[line.color ?? 0],
              lineWidth: 1,
              priceLineVisible: false,
              lastValueVisible: false,
              crosshairMarkerVisible: false,
              priceFormat,
            },
            p + 1,
          );
          s.setData(data.map(({ i, v }) => ({ time: time(i), value: v })));
          refHost = s;
        }
      }
      // keep bars, lines and axis ticks below the label row
      refHost?.priceScale().applyOptions({ scaleMargins: { top: PANE_TOP_MARGIN, bottom: 0.06 } });
      for (const price of pane.refs ?? []) {
        refHost?.createPriceLine({ price, color: col.muted, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "" });
      }
    });
    chart.panes().forEach((pane, i) => pane.setStretchFactor(i === 0 ? PRICE_H : paneH));
    // the pane labels sit at the top of each indicator pane, measured once laid out
    const frame = requestAnimationFrame(() => {
      const h = chart.panes().map((pane) => pane.getHeight());
      const t: number[] = [];
      let y = h[0] + 1;
      for (let k = 1; k < h.length; k++) {
        t.push(y);
        y += h[k] + 1;
      }
      setTops(t);
      setScaleW(chart.priceScale("right").width());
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
  }, [candles, ma, paneDefs, panes, period, theme, paneH, variant]);

  const chooseOverlay = (o: Overlay) => {
    setOverlay(o);
    try {
      localStorage.setItem(OVERLAY_KEY, o);
    } catch {
      // the choice still applies for this visit
    }
  };

  const choose = (p: number, id: Indicator) => {
    const next = panes.map((x, k) => (k === p ? id : x));
    setPanes(next);
    setPicking(null);
    savePanes(variant, next);
  };

  const at = hover ?? candles.length - 1;
  const cur = candles[at];
  const tab = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm transition-colors ${active ? "bg-navy font-semibold text-white" : "text-ink-soft hover:text-ink"}`;
  const priceText = (v: number) => (variant === "index" ? formatNumber(v, 2) : formatPrice(v));

  /** "DIF12-26:-1551.60▼": name, value and unit, then the change against the previous candle. */
  const label = (id: Indicator, l: Line, k: number) => {
    const v = l.values[at];
    const missing = v === null || v === undefined;
    const value = missing
      ? id === "foreign"
        ? text.kline_na
        : "—"
      : `${l.signed && v > 0 ? "+" : ""}${formatNumber(v, l.digits ?? 2)}${l.unit ?? ""}`;
    const name = l.name || (id === "foreign" ? text.kline_net : "");
    const style =
      l.kind === "line"
        ? { color: `var(${LINE_VARS[l.color ?? 0]})` }
        : missing
          ? undefined
          : { color: `var(${barUp(id, variant, candles, at, v) ? "--color-price-up" : "--color-price-down"})` };
    return (
      <span key={k} style={style} className={style ? "" : "text-ink-soft"}>
        {name && `${name}:`}
        {value}
        {!missing && <Arrow values={l.values} at={at} text={text} />}
      </span>
    );
  };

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
              .replace("{open}", priceText(cur.open))
              .replace("{high}", priceText(cur.high))
              .replace("{low}", priceText(cur.low))
              .replace("{close}", priceText(cur.close))}
          </p>
          <p className="flex flex-wrap gap-x-3">
            {ma.map((l, k) =>
              l.values[at] === null || l.values[at] === undefined ? null : (
                <span key={l.name} style={{ color: `var(${LINE_VARS[k]})` }}>
                  {l.name}:{priceText(l.values[at]!)}
                  <Arrow values={l.values} at={at} text={text} />
                </span>
              ),
            )}
          </p>
        </div>
      )}
      <div className="relative">
        {!file && <p className="flex h-40 items-center justify-center text-sm text-muted">{text.kline_loading}</p>}
        <div ref={box} className="w-full touch-none overscroll-contain" />
        {file &&
          panes.map((id, p) => (
            <div
              key={p}
              className="absolute left-0 z-10 flex items-center gap-1 text-xs tabular-nums"
              style={{ top: (tops[p] ?? 0) + 2, right: scaleW + 4 }}
            >
              <button
                type="button"
                onClick={() => setHelpFor(id)}
                aria-label={`${text[`kline_ind_${id}`]}，${text.kline_help}`}
                className="flex size-5 shrink-0 items-center justify-center rounded-full bg-surface/75 text-[13px] leading-none text-muted hover:text-brand"
              >
                ⓘ
              </button>
              <button
                type="button"
                onClick={() => setPicking(p)}
                aria-label={`${text[`kline_ind_${id}`]}，${text.kline_change}`}
                className="shrink-0 rounded-md border border-rule bg-surface/90 px-1.5 py-0.5 font-semibold text-ink hover:border-brand"
              >
                {text[`kline_ind_${id}`]}
                <span aria-hidden="true" className="ml-0.5 text-muted">›</span>
              </button>
              <div className="relative flex min-w-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden gap-x-2 overflow-x-auto whitespace-nowrap rounded-md bg-surface/75 px-1.5 py-0.5">
                {variant === "index" && id === "foreign" && (
                  <span className="text-ink-soft">
                    {text.kline_holding}:{text.kline_na}
                  </span>
                )}
                {paneDefs[p]?.lines.map((l, k) => label(id, l, k))}
              </div>
            </div>
          ))}
      </div>
      <StarNote label={text.kline_note_label}>
        <span className="block">{text.kline_note.replace("{days}", String(foreignDays))}</span>
      </StarNote>

      {picking !== null && (
        <Sheet
          title={text.kline_pick_one}
          onClose={() => setPicking(null)}
          closeText={text.kline_close}
        >
          <ul className="space-y-2">
            {choices.map((id) => (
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
        </Sheet>
      )}
      {helpFor !== null && (
        <Sheet title={text[`kline_ind_${helpFor}`]} onClose={() => setHelpFor(null)} closeText={text.kline_close}>
          <p className="text-sm leading-relaxed text-ink-soft">{text[`kline_help_${helpFor}`] ?? text[`kline_desc_${helpFor}`]}</p>
        </Sheet>
      )}
    </div>
  );
}
