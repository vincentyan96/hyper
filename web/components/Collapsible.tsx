"use client";

import { useEffect, useState } from "react";
import GlassCard from "@/components/GlassCard";

// A section folded by default with a one-line summary, so a reader knows the gist without opening
// it (readability spec article 8.4). It opens by itself when the page is reached at #id.
export default function Collapsible({
  id,
  title,
  summary,
  info,
  aside,
  addon,
  labels,
  defaultOpen = false,
  dense = false,
  children,
}: {
  id: string;
  title: React.ReactNode;
  summary: string;
  info?: React.ReactNode;
  aside?: React.ReactNode;
  /** a small control right of the title (e.g. a legend popover); kept outside the toggle button */
  addon?: React.ReactNode;
  labels: { more: string; less: string };
  defaultOpen?: boolean;
  /** tighter card and title row (大盤 modules) */
  dense?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    const check = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [id]);
  const chevron = (
    <span
      aria-hidden="true"
      className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-paper text-muted transition-colors group-hover:text-brand"
    >
      <svg
        width="10"
        height="10"
        viewBox="0 0 10 10"
        className={`transition-transform ${open ? "rotate-180" : ""}`}
      >
        <path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </span>
  );
  const heading = (
    <h2 id={id} className="scroll-mt-28 text-base font-semibold text-ink">
      {title}
    </h2>
  );
  return (
    <GlassCard aria-labelledby={id} compact={dense} className={open ? (dense ? "space-y-3" : "space-y-4") : ""}>
      <div className={`section-title flex items-start gap-3 ${open ? `border-b border-rule ${dense ? "pb-2.5" : "pb-3"}` : ""}`}>
        {addon ? (
          // the addon is its own control, so the row is split: title + addon, then a toggle for the rest
          <div className="group flex min-w-0 flex-1 items-start gap-3">
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`${id}-body`}
                  onClick={() => setOpen((o) => !o)}
                  className="min-w-0 text-left"
                >
                  {heading}
                </button>
                {addon}
                {aside && (
                  <span className="truncate text-xs tabular-nums text-muted">{aside}</span>
                )}
              </span>
              {!open && (
                <span
                  onClick={() => setOpen(true)}
                  className="mt-1 block cursor-pointer truncate text-sm text-ink-soft"
                >
                  {summary}
                </span>
              )}
            </span>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={`${id}-body`}
              aria-label={`${open ? labels.less : labels.more}`}
              onClick={() => setOpen((o) => !o)}
              className="shrink-0"
            >
              {chevron}
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-body`}
            aria-label={`${open ? labels.less : labels.more}`}
            onClick={() => setOpen((o) => !o)}
            className="group flex min-w-0 flex-1 items-start gap-3 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                {heading}
                {aside && (
                  <span className="truncate text-xs tabular-nums text-muted">{aside}</span>
                )}
              </span>
              {!open && (
                <span className="mt-1 block truncate text-sm text-ink-soft">{summary}</span>
              )}
            </span>
            {chevron}
          </button>
        )}
        {info && <span className="mt-0.5 shrink-0">{info}</span>}
      </div>
      <div id={`${id}-body`} hidden={!open} className={dense ? "space-y-4" : "space-y-5"}>
        {children}
      </div>
    </GlassCard>
  );
}
