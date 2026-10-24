"use client";

import { WatchIcon } from "@/components/Icons";

// The watchlist on/off switch, shared by the stock list and the stock page.
export default function WatchSwitch({
  on,
  label,
  onToggle,
}: {
  on: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      className={`relative h-8 w-14 shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-navy" : "bg-surface shadow-sm"}`}
    >
      <span
        className={`absolute top-1 left-1 flex size-6 items-center justify-center rounded-full transition-transform duration-200 ease-out ${on ? "translate-x-6 bg-white text-navy" : "bg-ink/[0.06] text-ink-soft dark:bg-white/10"}`}
      >
        <WatchIcon size={15} />
      </span>
    </button>
  );
}
