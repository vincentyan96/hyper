"use client";

import { Children, useId, useRef, useState } from "react";

import { GLASS } from "@/lib/glass";
import { useHashPanel } from "@/lib/useHashPanel";

export interface CardTab {
  label: string;
  /** one short reading under the label (e.g. the day's index move) */
  value?: React.ReactNode;
}

// Three summary cards across the top (laid out like the three cards at the top of 看重點). Every
// group of modules stays on the page below, each under its own heading; tapping a card scrolls to
// its group (Vincent, 2026-11-21: jump, not switch).
export default function CardTabs({
  tabs,
  label,
  children,
}: {
  tabs: CardTab[];
  /** accessible name of the card list */
  label: string;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState<number | null>(null);
  const id = useId();
  const panels = Children.toArray(children);
  const refs = useRef<(HTMLElement | null)[]>([]);
  useHashPanel(refs, setActive);
  const jump = (i: number) => {
    setActive(i);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    refs.current[i]?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };
  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      <nav aria-label={label} className="grid grid-cols-3 gap-2 sm:gap-3">
        {tabs.map((tab, i) => (
          <a
            key={tab.label}
            href={`#${id}-group-${i}`}
            aria-current={active === i ? "true" : undefined}
            onClick={(e) => {
              e.preventDefault();
              jump(i);
            }}
            className={`${GLASS} min-w-0 space-y-1 px-3 py-3 text-left transition-shadow sm:px-4 ${active === i ? "ring-2 ring-brand" : "hover:ring-1 hover:ring-brand/40"}`}
          >
            <span className={`block truncate text-sm font-semibold ${active === i ? "text-brand" : "text-ink"}`}>
              {tab.label}
            </span>
            {tab.value !== undefined && (
              <span className="block truncate text-xs tabular-nums text-ink-soft">{tab.value}</span>
            )}
          </a>
        ))}
      </nav>
      {panels.map((panel, i) => (
        <section
          key={i}
          id={`${id}-group-${i}`}
          aria-labelledby={`${id}-head-${i}`}
          className="scroll-mt-20 space-y-3"
          ref={(el) => {
            refs.current[i] = el;
          }}
        >
          <h2 id={`${id}-head-${i}`} className="px-1 text-lg font-semibold text-ink">
            {tabs[i]?.label}
          </h2>
          {panel}
        </section>
      ))}
    </div>
  );
}
