"use client";

import Link from "next/link";

import StockLogo from "@/components/StockLogo";
import StarNote, { BulbIcon } from "@/components/StarNote";
import StatusBadge from "@/components/StatusBadge";
import WatchAnalysis from "@/components/WatchAnalysis";
import { useSharedMove } from "@/lib/sharedMove";
import { GLASS } from "@/lib/glass";
import { formatPercent, formatPrice } from "@/lib/format";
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
  "grid grid-cols-[2.25rem_1fr_4rem_4.5rem] sm:grid-cols-[2.25rem_1fr_5rem_4.5rem_5rem] items-center gap-x-3";

type Market = "weight" | "twse" | "tpex";
const MARKETS: Market[] = ["weight", "twse", "tpex"];
const WEIGHT_INDEX = "臺灣50";
const LONG_PRESS_MS = 450;
const MOVE_SLOP = 10;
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
  const move = useSharedMove();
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
    `whitespace-nowrap rounded-full px-3 py-2 text-sm transition-colors ${active ? "bg-navy text-white" : "bg-surface text-ink-soft hover:text-ink"}`;

  return (
    <div className="space-y-4">
      <div className="space-y-4 md:flex md:items-center md:gap-4 md:space-y-0">
      <form
        role="search"
        className="md:flex-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (q && rows[0]) router.push(`/stock/${rows[0].code}/`);
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          {text.label}
        </label>
        <div className="flex items-center gap-3 rounded-2xl bg-surface px-4 focus-within:ring-4 focus-within:ring-brand/10">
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
            className="h-12 w-full bg-transparent text-base text-ink outline-none placeholder:text-muted"
          />
        </div>
      </form>

      {mode === "all" && (
        // tap a chip again to show every stock
        <div className="grid grid-cols-3 gap-2 md:w-80" role="group" aria-label={text.filter_label}>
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
      </div>
      {/* the page title already gives the full count */}
      {(q || market !== null || mode === "watch") && (
        <p className="px-0.5 text-xs text-muted" role="status">
          {text.count.replace("{count}", String(rows.length))}
        </p>
      )}

      {rows.length === 0 ? (
        <p className="py-8 text-muted">
          {(q
            ? text.empty
            : mode === "watch"
              ? text.empty_watch
              : text.empty_filter
          ).replace("{query}", q)}
        </p>
      ) : (
        // Each row is one link laid out on a grid. (An overlay link inside a <table>
        // relies on position: relative on <tr>, which Safari ignores: every overlay
        // then covered the whole table and all clicks went to the last row.)
        <div className={`${GLASS} px-4 sm:px-6`}>
          <div
            aria-hidden="true"
            className={`${ROW_GRID} border-b border-rule py-2 text-xs text-muted`}
          >
            <span />
            <span>{text.name}</span>
            <span className="text-right">{text.price_col}</span>
            <span className="hidden text-right sm:block">{text.yield_col}</span>
            <span className="text-right">{text.valuation}</span>
          </div>
          <ul>
            {rows.map((s, i) => (
              <li key={s.code} className="row-in border-b border-rule last:border-b-0">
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
                    : {
                        onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
                          if (press) e.preventDefault(); // the release after a long press
                          if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                          e.preventDefault();
                          move(`/stock/${s.code}/`, e.currentTarget);
                        },
                      })}
                  className={`${ROW_GRID} group -mx-2 min-h-[4.25rem] rounded-xl px-2 select-none py-2.5 transition-colors [-webkit-touch-callout:none] focus-visible:outline-none ${press?.code === s.code || (mode === "watch" && current === s.code) ? "bg-ink/[0.06] dark:bg-white/10" : ""}`}
                >
                  <span data-move="logo" className="flex w-fit">
                    <StockLogo name={s.name} logo={s.logo} abbr={s.abbr} />
                  </span>
                  <span className="min-w-0">
                    <span data-move="name" className="block w-fit max-w-full truncate text-[17px] font-semibold tracking-tight text-ink group-hover:text-brand">
                      {s.name}
                    </span>
                    <span className="block truncate text-xs tabular-nums text-muted">
                      {s.code} · {s.industry}
                    </span>
                  </span>
                  <span className="text-right tabular-nums">
                    <span data-move="price" className="ml-auto block w-fit text-[17px] font-medium text-ink">{formatPrice(s.close)}</span>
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
                  <span className="text-right text-sm text-muted">
                    {s.valuation ? <StatusBadge level={s.valuation.zone} text={zones[s.valuation.zone]} quiet /> : "—"}
                  </span>
                </Link>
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
          <p className="flex justify-end">
            <StarNote label={text.wc_note_label} icon={<BulbIcon />}>
              {text.watch_pick_hint}
            </StarNote>
          </p>
          <WatchAnalysis code={current} text={text} />
        </section>
      )}
      {press &&
        createPortal(
          <button
            ref={pressBtn}
            type="button"
            onClick={() => addFromPress(press.code)}
            style={{ position: "fixed", top: press.top, right: press.right + 8, transform: "translateY(-50%)" }}
            className={`z-50 flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold shadow-lg transition-transform ${over ? "scale-110 bg-button text-on-button" : "bg-navy text-white"}`}
          >
            <span aria-hidden="true">★</span>
            {watch.includes(press.code) ? text.long_press_open : text.long_press_add}
          </button>,
          document.body,
        )}
    </div>
  );
}
