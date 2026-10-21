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
  labels,
  defaultOpen = false,
  children,
}: {
  id: string;
  title: React.ReactNode;
  summary: string;
  info?: React.ReactNode;
  aside?: React.ReactNode;
  labels: { more: string; less: string };
  defaultOpen?: boolean;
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
  return (
    <GlassCard aria-labelledby={id} className={open ? "space-y-4" : ""}>
      <div
        className={`section-title space-y-2 pb-3 ${open ? "border-b border-rule" : ""}`}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id={id} className="scroll-mt-28 text-base font-semibold text-ink">
            {title}
          </h2>
          <span className="flex items-center gap-2">
            {aside && (
              <span className="text-xs tabular-nums text-muted">{aside}</span>
            )}
            {info}
          </span>
        </div>
        <div className="flex items-start justify-between gap-3">
          {!open ? (
            <p className="min-w-0 flex-1 text-sm leading-relaxed text-ink-soft">
              {summary}
            </p>
          ) : (
            <span />
          )}
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-body`}
            onClick={() => setOpen((o) => !o)}
            className="flex shrink-0 items-center gap-1 rounded-full border border-rule px-3 py-1 text-xs text-ink-soft hover:border-brand hover:text-brand"
          >
            {open ? labels.less : labels.more}
            <svg
              aria-hidden="true"
              width="10"
              height="10"
              viewBox="0 0 10 10"
              className={`transition-transform ${open ? "rotate-180" : ""}`}
            >
              <path
                d="M1 3l4 4 4-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
          </button>
        </div>
      </div>
      <div id={`${id}-body`} hidden={!open} className="space-y-5">
        {children}
      </div>
    </GlassCard>
  );
}
