import { useId } from "react";

import { formatPercent } from "@/lib/format";

export interface DonutPart {
  key: string;
  label: string;
  /** share of the whole, 0–1 */
  ratio: number;
  color: string;
}

// Category colours in a fixed order; the leftover ("not listed") is drawn in the rule colour.
export const DONUT_COLORS = [
  "var(--color-market)",
  "var(--color-portfolio)",
  "var(--color-gold)",
  "var(--color-etf)",
  "var(--color-stock)",
  "color-mix(in srgb, var(--color-portfolio) 50%, var(--color-ink))",
  "var(--color-navy)",
  "color-mix(in srgb, var(--color-market) 45%, var(--color-surface))",
];

/** A donut with its legend; every slice's share is written in the legend. */
export default function Donut({ parts, label }: { parts: DonutPart[]; label: string }) {
  const mask = useId();
  // arcs as dashes on one circle (circumference 100), starting at 12 o'clock
  let offset = 25;
  const arcs = parts.map((p) => {
    const len = Math.max(0, p.ratio * 100);
    const arc = { ...p, len, offset };
    offset -= len;
    return arc;
  });
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
      <svg viewBox="0 0 42 42" className="size-36 shrink-0" role="img" aria-label={label}>
        {/* a mask drawn round the ring, so the whole donut sweeps in as one stroke */}
        <mask id={mask}>
          <circle cx="21" cy="21" r="15.9155" fill="none" stroke="#fff" strokeWidth="7" strokeDasharray="101 101" transform="rotate(-90 21 21)" className="donut-sweep" />
        </mask>
        <g mask={`url(#${mask})`}>
        {arcs.map((a) => (
          <circle
            key={a.key}
            cx="21"
            cy="21"
            r="15.9155"
            fill="none"
            stroke={a.color}
            strokeWidth="5"
            strokeDasharray={`${a.len} ${100 - a.len}`}
            strokeDashoffset={a.offset}
          />
        ))}
        </g>
      </svg>
      <ul className="w-full space-y-1.5 text-sm">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-1.5 text-ink-soft">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
              <span className="truncate">{p.label}</span>
            </span>
            <span className="shrink-0 tabular-nums text-ink">{formatPercent(p.ratio)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
