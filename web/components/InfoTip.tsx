"use client";

import { useEffect, useId, useRef, useState } from "react";

// ⓘ next to a module title (spec 1.5, 3.4, 4.6). The first line is always the fixed disclaimer;
// then what the indicator is, how it is computed, the thresholds, where it falls now,
// and the data date and source.
export default function InfoTip({ label, disclaimer, children }: { label: string; disclaimer: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
        className="flex size-[20px] items-center justify-center rounded-full border border-muted/50 text-[12px] font-semibold leading-none text-muted hover:border-brand hover:text-brand"
      >
        i
      </button>
      {open && (
        <span
          id={id}
          role="note"
          className="not-hero absolute right-0 top-full z-30 mt-2 w-[min(20rem,calc(100vw-2.5rem))] space-y-1.5 rounded-xl border border-rule bg-surface p-3 text-left text-[13px] font-normal leading-relaxed text-ink-soft shadow-lg"
        >
          <span className="block font-semibold text-ink">{disclaimer}</span>
          {children}
        </span>
      )}
    </span>
  );
}
