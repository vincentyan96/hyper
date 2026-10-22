"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { WatchIcon } from "@/components/Icons";
import StockTable from "@/components/StockTable";

import type { IndexEntry } from "@/lib/types";

const WATCH_PATH = "/watchlist/";
const STOCKS_PATH = "/stocks/";
// the list fades out this long before the other view rises in (see .view-leave in globals.css)
const LEAVE_MS = 180;

type Mode = "all" | "watch";

// The stock list and the watchlist as one screen with a switch, like a browser's private mode:
// the current view fades out, a banner fades in and the list rises into place. The URL follows
// (pushState), so the bottom tab, reload and the back button all agree with the view.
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
    setTarget(next);
    setLeaving(true);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        window.history.pushState(null, "", next === "watch" ? WATCH_PATH : STOCKS_PATH);
        window.scrollTo({ top: 0 });
      },
      reduce ? 0 : LEAVE_MS,
    );
  };

  const on = (target ?? mode) === "watch";
  const enter = animate ? "view-enter" : "";

  return (
    <div className="space-y-4">
      <div className="flex min-h-8 items-center justify-between">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={text.watch_toggle}
          onClick={() => switchTo(on ? "all" : "watch")}
          className={`relative h-8 w-14 rounded-full transition-colors duration-200 ${on ? "bg-navy" : "bg-surface shadow-sm"}`}
        >
          <span
            className={`absolute top-1 left-1 flex size-6 items-center justify-center rounded-full transition-transform duration-200 ease-out ${on ? "translate-x-6 bg-white text-navy" : "bg-ink/[0.06] text-ink-soft dark:bg-white/10"}`}
          >
            <WatchIcon size={15} />
          </span>
        </button>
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
