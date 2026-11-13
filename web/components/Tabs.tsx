"use client";

import { Children, useId, useRef, useState } from "react";

import { useHashPanel } from "@/lib/useHashPanel";

// One panel at a time. All panels are in the server HTML; inactive ones are hidden.
export default function Tabs({
  labels,
  initial = 0,
  children,
}: {
  labels: string[];
  // index of the tab shown first
  initial?: number;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState(initial);
  const id = useId();
  const panels = Children.toArray(children);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useHashPanel(refs, setActive);
  return (
    <div className="min-w-0 space-y-5">
      <div
        role="tablist"
        className="flex gap-1 overflow-x-auto rounded-xl bg-paper p-1"
      >
        {labels.map((label, i) => (
          <button
            key={label}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={active === i}
            aria-controls={`${id}-panel-${i}`}
            onClick={() => setActive(i)}
            className={`flex-1 whitespace-nowrap rounded-lg px-2 py-2 sm:px-3 text-sm transition-colors ${active === i ? "bg-surface font-semibold text-brand shadow-sm" : "text-ink-soft hover:text-ink"}`}
          >
            {label}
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
