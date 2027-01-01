"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";

import Floating from "./Floating";
import { usePopover } from "./usePopover";

// A technical term. Only its first appearance on the page gets the dashed underline and opens a
// short explanation (readability spec article 2.2); later ones are plain text.
export default function GlossaryPopover({
  k,
  term,
  what,
  linkLabel,
}: {
  k: string;
  term: string;
  what: string;
  linkLabel: string;
}) {
  const { open, setOpen, ref, panelRef } = usePopover<HTMLSpanElement>();
  const [first, setFirst] = useState(false);
  const id = useId();
  useEffect(() => {
    setFirst(document.querySelector(`[data-term="${k}"]`) === ref.current);
  }, [k, ref]);
  return (
    <span ref={ref} data-term={k} className="relative inline">
      {first ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen((o) => !o);
          }}
          className="inline cursor-help text-inherit underline decoration-muted decoration-dashed decoration-1 underline-offset-4 hover:decoration-brand"
        >
          {term}
        </button>
      ) : (
        term
      )}
      {open && (
        <Floating
          anchor={ref}
          panel={panelRef}
          width={256}
          id={id}
          className="space-y-2 rounded-xl border border-rule bg-surface p-3 text-left text-[13px] font-normal normal-case leading-relaxed tracking-normal text-ink-soft shadow-lg"
        >
          <span className="block font-semibold text-ink">{term}</span>
          <span className="block">{what}</span>
          <Link
            href={`/glossary/#${k}`}
            className="block text-xs text-brand underline-offset-2 hover:underline"
          >
            {linkLabel} →
          </Link>
        </Floating>
      )}
    </span>
  );
}
