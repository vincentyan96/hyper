"use client";

import { Info } from "lucide-react";
import { useId } from "react";

import Floating from "./Floating";
import { usePopover } from "./usePopover";

/** The ⓘ button shared by every folded note (indicator ⓘ panels, calculation notes, disclaimers). */
export function StarButton({
  label,
  open,
  controls,
  onClick,
  icon = <Info size={16} aria-hidden="true" />,
}: {
  label: string;
  open: boolean;
  controls: string;
  onClick: () => void;
  /** the mark on the button; ⓘ unless a note asks for another (💡 legend, ! description) */
  icon?: React.ReactNode;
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
      {icon}
    </button>
  );
}

// Explanatory sentences (calculation scope, residuals, disclaimers) folded behind an ⓘ so the
// main view shows numbers only. The text is still in the page, one tap away.
export default function StarNote({
  label,
  align = "right",
  icon,
  children,
}: {
  /** accessible name of the button, e.g. 計算說明 */
  label: string;
  align?: "left" | "right";
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { open, setOpen, ref, panelRef } = usePopover<HTMLSpanElement>();
  const id = useId();
  return (
    <span ref={ref} className="relative inline-flex align-middle">
      <StarButton label={label} open={open} controls={id} icon={icon} onClick={() => setOpen((o) => !o)} />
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

/** Light-bulb mark for a colour legend. */
export function BulbIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18h6M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z" />
    </svg>
  );
}

/** "!" mark for a folded description. */
export function BangIcon() {
  return (
    <span aria-hidden="true" className="flex size-4 items-center justify-center rounded-full border border-current text-[10px] font-bold leading-none">
      !
    </span>
  );
}
