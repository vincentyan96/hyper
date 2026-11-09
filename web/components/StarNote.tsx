"use client";

import { useId } from "react";

import Floating from "./Floating";
import { usePopover } from "./usePopover";

/** The ★ button shared by every folded note (indicator ⓘ panels, calculation notes, disclaimers). */
export function StarButton({
  label,
  open,
  controls,
  onClick,
}: {
  label: string;
  open: boolean;
  controls: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={label}
      onClick={onClick}
      className={`flex size-[22px] items-center justify-center rounded-full text-[13px] leading-none transition-colors ${open ? "bg-brand/10 text-brand" : "text-muted hover:text-brand"}`}
    >
      ★
    </button>
  );
}

// Explanatory sentences (calculation scope, residuals, disclaimers) folded behind a ★ so the
// main view shows numbers only. The text is still in the page, one tap away.
export default function StarNote({
  label,
  align = "right",
  children,
}: {
  /** accessible name of the button, e.g. 計算說明 */
  label: string;
  align?: "left" | "right";
  children: React.ReactNode;
}) {
  const { open, setOpen, ref, panelRef } = usePopover<HTMLSpanElement>();
  const id = useId();
  return (
    <span ref={ref} className="relative inline-flex align-middle">
      <StarButton label={label} open={open} controls={id} onClick={() => setOpen((o) => !o)} />
      {open && (
        <Floating
          anchor={ref}
          panel={panelRef}
          width={320}
          align={align}
          id={id}
          className="space-y-1.5 rounded-xl border border-rule bg-surface p-3.5 text-left text-xs font-normal leading-relaxed text-ink-soft shadow-lg"
        >
          {children}
        </Floating>
      )}
    </span>
  );
}
