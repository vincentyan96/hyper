import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import GlassCard from "@/components/GlassCard";

const COLS = { 2: "grid-cols-2", 3: "grid-cols-1 sm:grid-cols-3", 4: "grid-cols-2 lg:grid-cols-4" } as const;

// A set of summary numbers: a grid of separate glass tiles on every screen size.
export function StatGroup({
  cols,
  children,
}: {
  cols: keyof typeof COLS;
  children: React.ReactNode;
}) {
  return (
    <div className={`grid gap-3 ${COLS[cols]}`}>
      {children}
    </div>
  );
}

// One summary number: small icon + label, value, optional detail line. `index` staggers the
// fade-in across the group. `wide` spans two columns with the detail beside the value;
// `compact` is a smaller tile for secondary numbers.
export default function StatTile({
  icon: Icon,
  label,
  value,
  detail,
  href,
  index = 0,
  corner,
  wide = false,
  compact = false,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  href?: string;
  index?: number;
  /** slot after the label, e.g. an ⓘ popover (kept outside the link) */
  corner?: React.ReactNode;
  wide?: boolean;
  compact?: boolean;
}) {
  const body = (
    <span
      className={`block ${compact ? "mt-2" : "mt-3"} ${wide ? "flex flex-wrap items-center gap-x-3 gap-y-1" : ""}`}
    >
      <span
        className={`block font-display font-semibold leading-tight tabular-nums tracking-tight text-ink ${compact ? "text-xl" : "text-[26px]"}`}
      >
        {value}
      </span>
      {detail && (
        <span className={`block text-xs text-ink-soft ${wide ? "" : "mt-1.5"}`}>
          {detail}
        </span>
      )}
    </span>
  );
  return (
    <GlassCard
      tile
      index={index}
      className={`${compact ? "p-3.5 sm:p-4" : "p-4 sm:p-5"} ${wide ? "col-span-2" : ""}`}
    >
      <span className="flex min-w-0 items-center gap-2 text-[13px] text-muted">
        <Icon size={16} aria-hidden="true" className="shrink-0 text-muted" />
        <span className="truncate">{label}</span>
        {corner}
      </span>
      {href ? (
        href.startsWith("#") ? (
          <a href={href} className="block hover:opacity-80">
            {body}
          </a>
        ) : (
          <Link href={href} className="block hover:opacity-80">
            {body}
          </Link>
        )
      ) : (
        body
      )}
    </GlassCard>
  );
}
