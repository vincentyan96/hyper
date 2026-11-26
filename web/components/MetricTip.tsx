"use client";

import { useEffect, useId } from "react";

import Floating from "./Floating";
import { usePopover } from "./usePopover";

/** One metric's entry from content/indicators.yaml (the site's single glossary). */
export interface MetricDefinition {
  term: string;
  what: string;
  calc: string;
  why: string;
}

/** Headings inside the panel: 怎麼算, 怎麼看. */
export interface MetricTipLabels {
  calc: string;
  why: string;
}

// fired with the opening tip's id, so every other tip on the page closes
const OPEN_EVENT = "hyper:metric-tip";

/**
 * Wraps a metric cell: a tap opens a small panel with the metric's definition, a second tap (or a tap
 * anywhere else, or Esc) closes it. Only one panel is open on the page at a time.
 */
export default function MetricTip({
  def,
  labels,
  className,
  children,
}: {
  def: MetricDefinition;
  labels: MetricTipLabels;
  className?: string;
  children: React.ReactNode;
}) {
  const { open, setOpen, ref, panelRef } = usePopover<HTMLButtonElement>();
  const id = useId();

  useEffect(() => {
    const onOther = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== id) setOpen(false);
    };
    window.addEventListener(OPEN_EVENT, onOther);
    return () => window.removeEventListener(OPEN_EVENT, onOther);
  }, [id, setOpen]);

  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`${def.term}：${def.what}`}
        onClick={() => {
          if (!open) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
          setOpen(!open);
        }}
        className={`block w-full cursor-help text-left transition-shadow ${open ? "ring-2 ring-brand/50" : ""} ${className ?? ""}`}
      >
        {children}
      </button>
      {open && (
        <Floating
          anchor={ref}
          panel={panelRef}
          width={260}
          id={id}
          className="space-y-1.5 rounded-xl border border-rule bg-surface p-3 text-left text-[13px] leading-relaxed text-ink-soft shadow-lg"
        >
          <span role="tooltip" className="block space-y-1.5">
            <span className="block font-semibold text-ink">{def.term}</span>
            <span className="block">{def.what}</span>
            <span className="block">
              <span className="font-medium text-ink">{labels.calc}：</span>
              {def.calc}
            </span>
            <span className="block">
              <span className="font-medium text-ink">{labels.why}：</span>
              {def.why}
            </span>
          </span>
        </Floating>
      )}
    </>
  );
}
