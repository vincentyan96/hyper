"use client";

import Link from "next/link";

import StockLogo from "@/components/StockLogo";
import WatchAnalysis from "@/components/WatchAnalysis";
import { GLASS } from "@/lib/glass";
import { formatOneDecimal, formatPercent, formatPrice, formatSigned, formatSignedPercent } from "@/lib/format";
import { loadWatchlist, onWatchlistChange, toggleWatch } from "@/lib/watchlist/store";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { IndexEntry } from "@/lib/types";

interface Props {
  stocks: IndexEntry[];
  text: Record<string, string>;
  zones: { low: string; mid: string; high: string };
  /** "all": the full list with market chips; "watch": only the watchlist, with horizon facts */
  mode?: "all" | "watch";
  /** after a long-press add: show the watchlist (defaults to opening its page) */
  onAdded?: () => void;
}

// logo | name | close and change | dividend yield (sm up) | valuation zone
const ROW_GRID =
  "grid grid-cols-[2.25rem_1fr_4.5rem_4rem] sm:grid-cols-[2.25rem_1fr_5rem_4.5rem_4.5rem] items-center gap-x-3";

type Market = "weight" | "twse" | "tpex" | "emerging";
const MARKETS: Market[] = ["weight", "twse", "tpex", "emerging"];
const WEIGHT_INDEX = "臺灣50";
const LONG_PRESS_MS = 450;
const MOVE_SLOP = 10;
type Horizon = "day" | "short" | "long";
const HORIZONS: Horizon[] = ["day", "short", "long"];

/** The facts shown under a watched stock for one horizon: [copy key, value] pairs. */
function horizonFacts(s: IndexEntry, h: Horizon, zones: Props["zones"]): [string, string][] {
  const g = s.signals;
  const out: [string, string | null][] =
    h === "day"
      ? [
          ["hz_amplitude", g?.amplitude != null ? formatPercent(g.amplitude) : null],
          ["hz_volume_ratio", g?.volume_ratio != null ? formatOneDecimal(g.volume_ratio) : null],
          ["hz_day_change", s.change_pct != null ? formatSignedPercent(s.change_pct) : null],
        ]
      : h === "short"
        ? [
            ["hz_ret5", g?.ret?.["5"] != null ? formatSignedPercent(g.ret["5"]) : null],
            ["hz_ma20", g?.ma20_gap != null ? formatSignedPercent(g.ma20_gap) : null],
            ["hz_foreign5", g?.foreign_5d != null ? formatSigned(g.foreign_5d) : null],
            ["hz_margin5", g?.margin_5d != null ? formatSigned(g.margin_5d) : null],
          ]
        : [
            ["hz_ret250", g?.ret?.["250"] != null ? formatSignedPercent(g.ret["250"]) : null],
            ["hz_ma60", g?.ma60_gap != null ? formatSignedPercent(g.ma60_gap) : null],
            ["hz_valuation", s.valuation ? zones[s.valuation.zone] : null],
            ["hz_yield", s.dividend_yield !== null ? formatPercent(s.dividend_yield) : null],
          ];
  return out.filter((f): f is [string, string] => f[1] !== null);
}

function matches(stock: IndexEntry, q: string): number {
  if (!q) return 0;
  if (stock.code === q) return 0;
  if (stock.code.startsWith(q)) return 1;
  if (stock.name.startsWith(q)) return 2;
  if (stock.name.includes(q)) return 3;
  if (stock.industry.includes(q)) return 4;
  return -1;
}


/** Where the long-press "add to watchlist" button floats: beside the pressed row. */
interface Press {
  code: string;
  top: number;
  right: number;
}

export default function StockTable({ stocks, text, zones, mode = "all", onAdded }: Props) {
  const [query, setQuery] = useState("");
  const [market, setMarket] = useState<Market | null>(null);
  const [watch, setWatch] = useState<string[]>([]);
  const [horizon, setHorizon] = useState<Horizon>("short");
  // watchlist: the stock analysed under the list (defaults to the first one)
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    const sync = () => setWatch(loadWatchlist());
    sync();
    return onWatchlistChange(sync);
  }, []);
  const router = useRouter();
  const [press, setPress] = useState<Press | null>(null);
  const [over, setOver] = useState(false);
  const pressBtn = useRef<HTMLButtonElement>(null);
  // the gesture in progress: start point and timer before it fires, then the open press
  const gesture = useRef<{ x: number; y: number; timer: number; fired: boolean } | null>(null);

  const addFromPress = (code: string) => {
    if (!loadWatchlist().includes(code)) toggleWatch(code);
    setPress(null);
    if (onAdded) onAdded();
    else router.push("/watchlist/");
  };

  const isOverButton = (x: number, y: number) => {
    const r = pressBtn.current?.getBoundingClientRect();
    return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  // Once the press opens, follow the finger at document level: block scrolling, light up the
  // button while the finger is on it, and add when the finger is released there.
  useEffect(() => {
    if (!press) return;
    const point = (e: PointerEvent | TouchEvent) =>
      "touches" in e ? (e.touches[0] ?? e.changedTouches[0]) : e;
    const move = (e: PointerEvent | TouchEvent) => {
      if (!gesture.current) return;
      if (e.cancelable) e.preventDefault();
      const p = point(e);
      setOver(isOverButton(p.clientX, p.clientY));
    };
    const up = (e: PointerEvent | TouchEvent) => {
      if (!gesture.current) return;
      gesture.current = null;
      const p = point(e);
      if (isOverButton(p.clientX, p.clientY)) addFromPress(press.code);
      setOver(false);
    };
    // a tap anywhere else closes the button when the finger was lifted elsewhere
    const down = (e: PointerEvent) => {
      if (!gesture.current && !isOverButton(e.clientX, e.clientY)) setPress(null);
    };
    const close = () => setPress(null);
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("pointermove", move);
    document.addEventListener("touchend", up);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointerdown", down);
    window.addEventListener("scroll", close, { passive: true });
    return () => {
      document.removeEventListener("touchmove", move);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("touchend", up);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointerdown", down);
      window.removeEventListener("scroll", close);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [press]);

  const pressHandlers = (code: string) =>
    mode === "watch"
      ? {}
      : {
          onPointerDown: (e: React.PointerEvent<HTMLAnchorElement>) => {
            if (e.button !== 0) return;
            const row = e.currentTarget;
            const g = { x: e.clientX, y: e.clientY, fired: false, timer: 0 };
            g.timer = window.setTimeout(() => {
              g.fired = true;
              const r = row.getBoundingClientRect();
              setPress({ code, top: r.top + r.height / 2, right: document.documentElement.clientWidth - r.right });
              navigator.vibrate?.(10);
            }, LONG_PRESS_MS);
            gesture.current = g;
          },
          onPointerMove: (e: React.PointerEvent) => {
            const g = gesture.current;
            if (g && !g.fired && Math.hypot(e.clientX - g.x, e.clientY - g.y) > MOVE_SLOP) {
              clearTimeout(g.timer);
              gesture.current = null;
            }
          },
          onPointerUp: () => {
            const g = gesture.current;
            if (g && !g.fired) {
              clearTimeout(g.timer);
              gesture.current = null;
            }
          },
          onPointerCancel: () => {
            const g = gesture.current;
            if (g && !g.fired) {
              clearTimeout(g.timer);
              gesture.current = null;
            }
          },
          onClick: (e: React.MouseEvent) => {
            // the release after a long press must not follow the link
            if (press) e.preventDefault();
          },
          onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
        };
  const inputId = useId();
  const q = query.trim();
  // Industries ordered by their total market value, so the largest industry comes first.
  const industryRank = useMemo(() => {
    const total = new Map<string, number>();
    for (const s of stocks) total.set(s.industry, (total.get(s.industry) ?? 0) + (s.market_value ?? 0));
    const order = [...total.keys()].sort((a, b) => total.get(b)! - total.get(a)! || a.localeCompare(b));
    return new Map(order.map((k, i) => [k, i]));
  }, [stocks]);

  // weight stocks: largest market value first; a market: grouped by industry, largest first
  // within it; the full list and the watchlist keep code order.
  const grouped = mode === "all" && market !== null && market !== "weight" && !q;
  const rows = useMemo(() => {
    const keep = (s: IndexEntry) =>
      mode === "watch"
        ? watch.includes(s.code)
        : market === null ||
          (market === "weight" ? s.index === WEIGHT_INDEX : s.market === market);
    const byValue = (a: IndexEntry, b: IndexEntry) => (b.market_value ?? 0) - (a.market_value ?? 0);
    const order =
      mode === "all" && market === "weight"
        ? byValue
        : mode === "all" && market !== null
          ? (a: IndexEntry, b: IndexEntry) =>
              industryRank.get(a.industry)! - industryRank.get(b.industry)! || byValue(a, b)
          : (a: IndexEntry, b: IndexEntry) => a.code.localeCompare(b.code);
    return stocks
      .map((s) => ({ s, rank: matches(s, q) }))
      .filter((x) => x.rank >= 0 && keep(x.s))
      .sort((a, b) => (q ? a.rank - b.rank : 0) || order(a.s, b.s) || a.s.code.localeCompare(b.s.code))
      .map((x) => x.s);
  }, [q, stocks, mode, market, watch, industryRank]);

  const current = mode === "watch" ? (rows.find((r) => r.code === selected) ?? rows[0])?.code ?? null : null;

  const chip = (active: boolean) =>
    `whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition-colors ${active ? "bg-navy text-white" : "bg-surface text-ink-soft shadow-sm hover:text-ink"}`;

  return (
    <div className="space-y-4">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q && rows[0]) router.push(`/stock/${rows[0].code}/`);
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          {text.label}
        </label>
        <div className="flex items-center gap-3 rounded-2xl bg-surface px-4 shadow-sm focus-within:ring-4 focus-within:ring-brand/10">
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 20 20"
            className="shrink-0 text-muted"
          >
            <circle
              cx="8.5"
              cy="8.5"
              r="6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path d="M13 13l5 5" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          <input
            id={inputId}
            type="search"
            inputMode="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={text.placeholder}
            className="h-12 w-full bg-transparent text-lg text-ink outline-none placeholder:text-muted"
          />
        </div>
      </form>

      {mode === "all" && (
        // tap a chip again to show every stock
        <div className="grid grid-cols-4 gap-2" role="group" aria-label={text.filter_label}>
          {MARKETS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={market === m}
              onClick={() => setMarket(market === m ? null : m)}
              className={chip(market === m)}
            >
              {text[`filter_${m}`]}
            </button>
          ))}
        </div>
      )}
      <div className="flex text-sm">
        <span className="self-center text-xs text-muted">
          {text.count.replace("{count}", String(rows.length))}
        </span>
      </div>

      {mode === "watch" && (
        <div className="space-y-3">
          <div role="radiogroup" aria-label={text.horizon_label} className="grid grid-cols-3 gap-2">
            {HORIZONS.map((h) => (
              <button
                key={h}
                type="button"
                role="radio"
                aria-checked={horizon === h}
                onClick={() => setHorizon(h)}
                className={`rounded-xl border px-3 py-2.5 text-sm transition-colors ${horizon === h ? "border-stock bg-stock/10 font-semibold text-stock" : "border-rule bg-surface text-ink-soft hover:text-ink"}`}
              >
                {text[`horizon_${h}`]}
              </button>
            ))}
          </div>
          <div className={`${GLASS} space-y-2 p-4`}>
            <p className="font-semibold text-ink">{text[`horizon_${horizon}_title`]}</p>
            <p className="text-sm text-ink-soft">{text[`horizon_${horizon}_scope`]}</p>
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-ink-soft">
              {text[`horizon_${horizon}_points`].split("|").map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <p className="text-xs leading-relaxed text-muted">{text.horizon_note}</p>
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="py-8 text-muted">
          {(q
            ? text.empty
            : mode === "watch"
              ? text.empty_watch
              : market === "emerging"
                ? text.empty_emerging
                : text.empty_filter
          ).replace("{query}", q)}
        </p>
      ) : (
        // Each row is one link laid out on a grid. (An overlay link inside a <table>
        // relies on position: relative on <tr>, which Safari ignores: every overlay
        // then covered the whole table and all clicks went to the last row.)
        <div className={`${GLASS} px-4`}>
          <div
            aria-hidden="true"
            className={`${ROW_GRID} border-b border-rule py-2.5 text-xs text-muted`}
          >
            <span />
            <span>{text.name}</span>
            <span className="text-right">{text.price_col}</span>
            <span className="hidden text-right sm:block">{text.yield_col}</span>
            <span className="text-right">{text.valuation}</span>
          </div>
          <ul>
            {rows.map((s, i) => (
              <li key={s.code} className="border-b border-rule last:border-b-0">
                {grouped && rows[i - 1]?.industry !== s.industry && (
                  <p className="pt-3 pb-1 text-xs font-semibold text-ink-soft">{s.industry}</p>
                )}
                <Link
                  href={`/stock/${s.code}/`}
                  {...pressHandlers(s.code)}
                  {...(mode === "watch"
                    ? {
                        "aria-current": current === s.code ? ("true" as const) : undefined,
                        onClick: (e: React.MouseEvent) => {
                          // in the watchlist a tap shows the analysis below instead of leaving
                          e.preventDefault();
                          setSelected(s.code);
                          document.getElementById("watch-analysis")?.scrollIntoView({ behavior: "smooth", block: "start" });
                        },
                      }
                    : {})}
                  className={`${ROW_GRID} group select-none py-3 transition-colors [-webkit-touch-callout:none] focus-visible:outline-none ${press?.code === s.code || (mode === "watch" && current === s.code) ? "rounded-xl bg-ink/[0.06] dark:bg-white/10" : ""}`}
                >
                  <StockLogo code={s.code} name={s.name} logo={s.logo} abbr={s.abbr} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink group-hover:text-brand">
                      {s.name}
                    </span>
                    <span className="block truncate text-xs tabular-nums text-muted">
                      {s.code} · {s.industry}
                    </span>
                  </span>
                  <span className="text-right tabular-nums">
                    <span className="block text-sm text-ink">{formatPrice(s.close)}</span>
                    {s.change_pct != null && (
                      <span
                        className={`block text-xs ${s.change_pct > 0 ? "text-price-up" : s.change_pct < 0 ? "text-price-down" : "text-price-flat"}`}
                      >
                        {s.change_pct > 0 ? "▲" : s.change_pct < 0 ? "▼" : ""}
                        {formatPercent(Math.abs(s.change_pct))}
                      </span>
                    )}
                  </span>
                  <span className="hidden text-right text-sm tabular-nums text-ink-soft sm:block">
                    {s.dividend_yield !== null ? `${(s.dividend_yield * 100).toFixed(1)}%` : "—"}
                  </span>
                  <span className="text-right text-sm text-ink-soft">
                    {s.valuation ? zones[s.valuation.zone] : "—"}
                  </span>
                </Link>
                {mode === "watch" && (
                  <p className="-mt-1 flex flex-wrap gap-x-3 gap-y-0.5 pb-3 pl-[3rem] text-xs tabular-nums text-ink-soft">
                    {horizonFacts(s, horizon, zones).map(([k, v]) => (
                      <span key={k}>{text[k].replace("{v}", v)}</span>
                    ))}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {mode === "all" && rows.length > 0 && (
        <p className="text-center text-xs text-muted">{text.long_press_hint}</p>
      )}
      {mode === "watch" && current && (
        <section id="watch-analysis" className={`${GLASS} scroll-mt-28 space-y-2 p-4`}>
          <p className="text-xs text-muted">{text.watch_pick_hint}</p>
          <WatchAnalysis code={current} horizon={horizon} text={text} />
        </section>
      )}
      {press &&
        createPortal(
          <button
            ref={pressBtn}
            type="button"
            onClick={() => addFromPress(press.code)}
            style={{ position: "fixed", top: press.top, right: press.right + 8, transform: "translateY(-50%)" }}
            className={`z-50 flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold shadow-lg transition-transform ${over ? "scale-110 bg-brand text-white" : "bg-navy text-white"}`}
          >
            <span aria-hidden="true">★</span>
            {watch.includes(press.code) ? text.long_press_open : text.long_press_add}
          </button>,
          document.body,
        )}
    </div>
  );
}
