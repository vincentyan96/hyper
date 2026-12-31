"use client";

import { Children, useId, useRef, useState } from "react";

import SlideThumb from "@/components/SlideThumb";
import { useHashPanel } from "@/lib/useHashPanel";

// One panel at a time. All panels are in the server HTML; inactive ones are hidden.
export default function Tabs({
  labels,
  initial = 0,
  className = "space-y-3",
  children,
}: {
  labels: string[];
  // index of the tab shown first
  initial?: number;
  /** space between the bar and the panel */
  className?: string;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState(initial);
  // which way the new panel comes in; empty until a tab is tapped, so nothing moves on load
  const [dir, setDir] = useState<"" | "next" | "prev">("");
  const id = useId();
  const panels = Children.toArray(children);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useHashPanel(refs, setActive);
  return (
    <div className={`min-w-0 ${className}`}>
      <div
        role="tablist"
        // on wide screens the bar is as long as its choices need, not as wide as the page
        style={{ "--seg-max": `${labels.length * 9}rem` } as React.CSSProperties}
        className="relative flex gap-1 sm:max-w-[var(--seg-max)] overflow-x-auto rounded-xl bg-ink/[0.05] p-1 dark:bg-white/[0.08]"
      >
        <SlideThumb active={active} className="rounded-lg bg-surface shadow-sm dark:bg-[#48484a]" />
        {labels.map((label, i) => (
          <button
            key={label}
            type="button"
            role="tab"
            data-seg
            id={`${id}-tab-${i}`}
            aria-selected={active === i}
            aria-controls={`${id}-panel-${i}`}
            onClick={() => {
              if (i !== active) setDir(i > active ? "next" : "prev");
              setActive(i);
            }}
            className={`relative z-[1] flex-1 whitespace-nowrap rounded-lg px-1 py-2 sm:px-3 text-sm ${active === i ? "bg-surface font-semibold text-ink in-data-[thumb]:bg-transparent" : "text-ink-soft hover:text-ink"}`}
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
          className={dir && `panel-${dir}`}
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
