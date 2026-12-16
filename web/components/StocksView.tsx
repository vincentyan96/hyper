"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import StockTable from "@/components/StockTable";
import WatchSwitch from "@/components/WatchSwitch";
import { setWatchReturn, takeWatchReturn } from "@/lib/watchlist/return";

import type { IndexEntry } from "@/lib/types";

const WATCH_PATH = "/watchlist/";
const STOCKS_PATH = "/stocks/";
// the list fades out this long before the other view rises in (see .view-leave in globals.css)
const LEAVE_MS = 180;

type Mode = "all" | "watch";

// The stock list and the watchlist as one screen with a switch, like a browser's private mode:
// the current view fades out, a banner fades in and the list rises into place. The URL follows
// (pushState), so the bottom tab, reload and the back button all agree with the view.
// horizontal distance (px) a finger must travel to switch views
const SWIPE_MIN = 60;

export default function StocksView({
  stocks,
  text,
  zones,
  titles,
  hint,
}: {
  stocks: IndexEntry[];
  text: Record<string, string>;
  zones: React.ComponentProps<typeof StockTable>["zones"];
  titles: Record<Mode, string>;
  hint: string;
}) {
  const path = usePathname();
  const mode: Mode = path.startsWith("/watchlist") ? "watch" : "all";
  const [target, setTarget] = useState<Mode | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [animate, setAnimate] = useState(false);
  const shown = useRef(mode);
  const router = useRouter();

  // the stock list itself was opened: a pending return to a stock page no longer applies
  useEffect(() => {
    if (mode === "all") setWatchReturn(null);
  }, [mode]);

  // any change of view after the first render (switch, long press, back button) plays the entrance
  useEffect(() => {
    if (shown.current !== mode) {
      shown.current = mode;
      setAnimate(true);
      setLeaving(false);
      setTarget(null);
    }
  }, [mode]);

  const switchTo = (next: Mode) => {
    if (next === mode || leaving) return;
    // the watchlist was opened from a stock page: go back to that stock's analysis
    const back = next === "all" ? takeWatchReturn() : null;
    setTarget(next);
    setLeaving(true);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        if (back) {
          router.push(`/stock/${back}/`);
          return;
        }
        window.history.pushState(null, "", next === "watch" ? WATCH_PATH : STOCKS_PATH);
        window.scrollTo({ top: 0 });
      },
      reduce ? 0 : LEAVE_MS,
    );
  };

  // swipe left for the watchlist, right for the stock list (Vincent 2026-12-15, S6); a mostly
  // vertical move is a scroll and is ignored
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const p = e.touches[0];
    swipe.current = e.touches.length === 1 && p ? { x: p.clientX, y: p.clientY } : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = swipe.current;
    swipe.current = null;
    const p = e.changedTouches[0];
    if (!start || !p) return;
    const dx = p.clientX - start.x;
    const dy = p.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    switchTo(dx < 0 ? "watch" : "all");
  };

  const on = (target ?? mode) === "watch";
  const enter = animate ? "view-enter" : "";

  return (
    <div className="min-h-[60vh] space-y-4" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="flex min-h-8 items-center justify-between">
        <WatchSwitch on={on} label={text.watch_toggle} onToggle={() => switchTo(on ? "all" : "watch")} />
        {mode === "watch" && (
          <button
            key={`banner-${mode}`}
            type="button"
            onClick={() => switchTo("all")}
            className={`flex items-center gap-1 text-sm text-ink-soft ${animate ? "view-fade" : ""} ${leaving ? "view-leave" : ""}`}
          >
            {text.watch_banner}
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 20 20">
              <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          </button>
        )}
        <span className="w-14" />
      </div>
      <div key={mode} className={`space-y-8 ${leaving ? "view-leave" : ""}`}>
        <header className={`page-hero space-y-1.5 ${animate ? "view-fade" : ""}`}>
          <h1 className="text-[28px] font-semibold tracking-tight text-ink">{titles[mode]}</h1>
          {mode === "all" && <p className="text-sm text-muted">{hint}</p>}
        </header>
        <div className={enter}>
          <StockTable
            mode={mode}
            stocks={stocks}
            text={text}
            zones={zones}
            onAdded={() => switchTo("watch")}
          />
        </div>
      </div>
    </div>
  );
}
