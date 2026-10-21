import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import GlassCard from "@/components/GlassCard";
import { GLASS, GLASS_SM } from "@/lib/glass";

const COLS = { 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" } as const;

// A set of summary numbers. Phones: one grouped panel, a row per number (label left, value
// right), so four numbers fit on one screen. From sm up: a grid of separate glass tiles.
export function StatGroup({
  cols,
  children,
}: {
  cols: keyof typeof COLS;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${GLASS} divide-y divide-rule sm:grid sm:gap-3 sm:divide-y-0 sm:rounded-none sm:border-0 sm:bg-transparent sm:shadow-none sm:backdrop-blur-none sm:dark:bg-transparent ${COLS[cols]}`}
    >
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
    <span className="block text-right sm:mt-3 sm:text-left">
      <span className="block text-[17px] font-semibold tabular-nums tracking-tight text-ink sm:font-display sm:text-[26px] sm:leading-tight">
        {value}
      </span>
      {detail && (
        <span className="mt-0.5 block text-xs text-ink-soft sm:mt-1.5">
          {detail}
        </span>
      )}
    </span>
  );
  return (
    <GlassCard
      tile
      index={index}
      surface={GLASS_SM}
      className="flex items-center justify-between gap-3 px-4 py-3.5 sm:block sm:p-5"
    >
      <span className="flex min-w-0 items-center gap-2 text-sm text-ink-soft sm:text-[13px] sm:text-muted">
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
