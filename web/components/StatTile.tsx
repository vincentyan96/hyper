import Link from "next/link";
import type { LucideIcon } from "lucide-react";

import GlassCard from "@/components/GlassCard";

// One summary number in a stat grid: icon chip, small label, big value, optional detail line.
// `index` staggers the fade-in across the grid.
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
  /** top-right slot, e.g. an ⓘ popover (kept outside the link) */
  corner?: React.ReactNode;
}) {
  const body = (
    <span className="mt-3 block space-y-1">
      <span className="block text-xs text-muted">{label}</span>
      <span className="block font-display text-2xl font-semibold tabular-nums text-ink">
        {value}
      </span>
      {detail && <span className="block text-xs text-ink-soft">{detail}</span>}
    </span>
  );
  return (
    <GlassCard tile index={index} className="p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
          <Icon size={18} aria-hidden="true" />
        </span>
        {corner}
      </div>
      {href ? (
        href.startsWith("#") ? (
          <a href={href} className="block hover:opacity-90">
            {body}
          </a>
        ) : (
          <Link href={href} className="block hover:opacity-90">
            {body}
          </Link>
        )
      ) : (
        body
      )}
    </GlassCard>
  );
}
