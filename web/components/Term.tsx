"use client";

import { useEffect, useId, useRef, useState } from "react";

// A term with a "?" that opens a one-sentence everyday analogy. Closes on outside tap or Escape.
export default function Term({
  label,
  tip,
  icon = "?",
}: {
  label: string;
  tip: string;
  icon?: "?" | "!";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !ref.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <span ref={ref} className="relative inline-flex items-center gap-1">
      {label}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={icon === "!" ? `${label}代表什麼` : `${label}是什麼？`}
        onClick={() => setOpen((o) => !o)}
        className="flex size-[18px] items-center justify-center rounded-full border border-brand/40 text-[11px] font-semibold leading-none text-brand hover:bg-brand/10"
      >
        {icon}
      </button>
      {open && (
        <span
          id={id}
          role="note"
          className="not-hero absolute left-0 top-full z-30 mt-2 w-64 rounded-xl border border-rule bg-surface p-3 text-left text-[13px] font-normal leading-relaxed text-ink-soft shadow-lg"
        >
          {tip}
        </span>
      )}
    </span>
  );
}
