"use client";

import { Children, useId, useRef, useState } from "react";

import { GLASS } from "@/lib/glass";
import { useHashPanel } from "@/lib/useHashPanel";

export interface CardTab {
  label: string;
  /** one short reading under the label (e.g. the day's index move) */
  value?: React.ReactNode;
}

// Three summary cards across the top that work as tabs: tapping one shows its group of modules
// below (the 看分析 view, laid out like the three cards at the top of 看重點).
export default function CardTabs({
  tabs,
  label,
  children,
}: {
  tabs: CardTab[];
  /** accessible name of the tab list */
  label: string;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState(0);
  const id = useId();
  const panels = Children.toArray(children);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useHashPanel(refs, setActive);
  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      <div role="tablist" aria-label={label} className="grid grid-cols-3 gap-2 sm:gap-3">
        {tabs.map((tab, i) => (
          <button
            key={tab.label}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={active === i}
            aria-controls={`${id}-panel-${i}`}
            onClick={() => setActive(i)}
            className={`${GLASS} min-w-0 space-y-1 px-3 py-3 text-left transition-shadow sm:px-4 ${active === i ? "ring-2 ring-brand" : "opacity-80 hover:opacity-100"}`}
          >
            <span className={`block truncate text-sm font-semibold ${active === i ? "text-brand" : "text-ink"}`}>
              {tab.label}
            </span>
            {tab.value !== undefined && (
              <span className="block truncate text-xs tabular-nums text-ink-soft">{tab.value}</span>
            )}
          </button>
        ))}
      </div>
      {panels.map((panel, i) => (
        <div
          key={i}
          role="tabpanel"
          id={`${id}-panel-${i}`}
          aria-labelledby={`${id}-tab-${i}`}
          hidden={active !== i}
          ref={(el) => {
            refs.current[i] = el;
          }}
        >
          {panel}
        </div>
      ))}
    </div>
  );
}
