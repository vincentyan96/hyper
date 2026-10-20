"use client";

import { useId } from "react";

import { usePopover } from "./usePopover";

export interface InfoText {
  what: string;
  why: string;
  calc: string;
  source: string;
  update: string;
}

// ⓘ in the fixed order of readability spec article 1: what it is, why it matters, where it is now,
// then how it is computed (folded under 看算法), and one disclaimer line last.
export default function InfoPopover({
  text,
  labels,
  disclaimer,
  now,
  calcExtra,
  date,
  align = "right",
}: {
  text: InfoText;
  labels: Record<string, string>;
  disclaimer: string;
  now?: React.ReactNode;
  calcExtra?: React.ReactNode;
  date?: string | null;
  align?: "left" | "right";
}) {
  const { open, setOpen, ref } = usePopover<HTMLSpanElement>();
  const id = useId();
  const head = "block text-[11px] font-semibold tracking-wide text-muted";
  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={labels.info}
        onClick={() => setOpen((o) => !o)}
        className="flex size-[22px] items-center justify-center rounded-full border border-muted/50 text-[12px] font-semibold leading-none text-muted hover:border-brand hover:text-brand"
      >
        i
      </button>
      {open && (
        <span
          id={id}
          role="note"
          className={`not-hero absolute ${align === "right" ? "right-0" : "left-0"} top-full z-30 mt-2 block max-h-[70vh] w-[min(21rem,calc(100vw-2.5rem))] space-y-3 overflow-y-auto rounded-xl border border-rule bg-surface p-3.5 text-left text-[13px] font-normal leading-relaxed text-ink-soft shadow-lg`}
        >
          <span className="block">
            <span className={head}>{labels.what}</span>
            <span className="block text-[14px] font-medium text-ink">
              {text.what}
            </span>
          </span>
          <span className="block">
            <span className={head}>{labels.why}</span>
            <span className="block">{text.why}</span>
          </span>
          {now && (
            <span className="block">
              <span className={head}>{labels.now}</span>
              <span className="block space-y-1 text-ink">{now}</span>
            </span>
          )}
          <details className="group block">
            <summary className="cursor-pointer text-xs font-medium text-brand">
              {labels.calc}
            </summary>
            <span className="mt-1.5 block space-y-1 text-xs leading-relaxed text-ink-soft">
              <span className="block">{text.calc}</span>
              {calcExtra}
              <span className="block text-muted">
                {labels.source}：{text.source}
              </span>
              <span className="block text-muted">
                {labels.update}：{text.update}
              </span>
              {date && (
                <span className="block text-muted">
                  {labels.date.replace("{date}", date)}
                </span>
              )}
            </span>
          </details>
          <span className="block border-t border-rule pt-2 text-[11px] text-muted">
            {disclaimer}
          </span>
        </span>
      )}
    </span>
  );
}
