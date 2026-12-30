"use client";

import { useEffect, useRef, useState } from "react";

import GlassCard from "@/components/GlassCard";
import { useDisclosure } from "@/lib/useDisclosure";

// A section folded by default with a one-line summary, so a reader knows the gist without opening
// it (readability spec article 8.4). It opens by itself when the page is reached at #id.
export default function Collapsible({
  id,
  title,
  summary,
  preview,
  middle,
  info,
  aside,
  addon,
  labels,
  defaultOpen = false,
  children,
}: {
  id: string;
  title: React.ReactNode;
  summary: string;
  /** shown under the title while folded, in place of the summary line: the section's key numbers */
  preview?: React.ReactNode;
  /** like `preview`, with its own controls: a tap on it does not open the section */
  middle?: React.ReactNode;
  info?: React.ReactNode;
  aside?: React.ReactNode;
  /** a small control right of the title (e.g. a legend popover); kept outside the toggle button */
  addon?: React.ReactNode;
  labels: { more: string; less: string };
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const { open, setOpen, body } = useDisclosure(defaultOpen);
  // the block under the title gives its place to the content on opening, and grows back on closing
  const lead = useRef<HTMLDivElement>(null);
  const [moved, setMoved] = useState(false);
  const toggle = () => {
    setMoved(true);
    setOpen(!open, lead.current?.getBoundingClientRect().height);
  };
  const back = moved ? "fold-in" : "view-fade";
  useEffect(() => {
    const check = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [id, setOpen]);
  const chevron = (
    <span
      aria-hidden="true"
      className="flex size-7 shrink-0 items-center justify-center text-muted transition-colors group-hover:text-ink"
    >
      <svg
        width="13"
        height="13"
        viewBox="0 0 10 10"
        className={`transition-transform duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${open ? "rotate-180" : ""}`}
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
    <GlassCard aria-labelledby={id}>
      <div className={"section-title flex items-start gap-3"}>
        {addon ? (
          // the addon is its own control, so the row is split: title + addon, then a toggle for the rest
          <div className="group flex min-w-0 flex-1 items-start gap-3">
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`${id}-body`}
                  onClick={toggle}
                  className="min-w-0 text-left"
                >
                  {heading}
                </button>
                {addon}
                {aside && (
                  <span className="truncate text-xs tabular-nums text-muted">{aside}</span>
                )}
              </span>
              {!open && !preview && !middle && (
                <span
                  onClick={() => setOpen(true)}
                  className="view-fade mt-1 block cursor-pointer truncate text-sm text-ink-soft"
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
              onClick={toggle}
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
            onClick={toggle}
            className="group flex min-w-0 flex-1 items-start gap-3 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                {heading}
                {aside && (
                  <span className="truncate text-xs tabular-nums text-muted">{aside}</span>
                )}
              </span>
              {!open && !preview && !middle && (
                <span className="view-fade mt-1 block truncate text-sm text-ink-soft">{summary}</span>
              )}
            </span>
            {chevron}
          </button>
        )}
        {info && <span className="mt-0.5 shrink-0">{info}</span>}
      </div>
      {!open && preview && (
        // a larger target for the same toggle; keyboard and screen readers use the button above
        <div ref={lead} onClick={toggle} className={`${back} cursor-pointer`}>
          <div className="min-h-0">
            <div className="pt-3">{preview}</div>
          </div>
        </div>
      )}
      {!open && middle && (
        <div ref={lead} className={back}>
          <div className="min-h-0">
            <div className="pt-3">{middle}</div>
          </div>
        </div>
      )}
      <div id={`${id}-body`} {...body}>
        <div className="space-y-4 pt-3">{children}</div>
      </div>
    </GlassCard>
  );
}
