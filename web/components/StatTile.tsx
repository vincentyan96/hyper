import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import GlassCard from "@/components/GlassCard";

const COLS = { 3: "grid-cols-1 sm:grid-cols-3", 4: "grid-cols-2 lg:grid-cols-4" } as const;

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
// fade-in across the group.
export default function StatTile({
  icon: Icon,
  label,
  value,
  detail,
  href,
  index = 0,
  corner,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  href?: string;
  index?: number;
  /** slot after the label, e.g. an ⓘ popover (kept outside the link) */
  corner?: React.ReactNode;
}) {
  const body = (
    <span className="mt-3 block">
      <span className="block font-display text-[26px] font-semibold leading-tight tabular-nums tracking-tight text-ink">
        {value}
      </span>
      {detail && (
        <span className="mt-1.5 block text-xs text-ink-soft">
          {detail}
        </span>
      )}
    </span>
  );
  return (
    <GlassCard tile index={index} className="p-4 sm:p-5">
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
