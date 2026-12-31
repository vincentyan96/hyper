import { formatNumber, formatPercent } from "@/lib/format";

const tone = (v: number) => (!v ? "text-price-flat" : v > 0 ? "text-price-up" : "text-price-down");
const arrow = (v: number) => (v > 0 ? "▲" : v < 0 ? "▼" : "—");

// Top of the market page: the index close in large type, the day's change, and three key numbers.
// No line chart here (Vincent 2026-12-29); the K-line page is one tap away.
export default function IndexHero({
  name,
  close,
  change,
  pct,
  closeLabel,
  periods,
  stats,
  link,
  aside,
}: {
  name: string;
  close: number;
  change: number | null;
  pct: number | null;
  closeLabel: string;
  /** the changes over the periods the reader chose */
  periods?: React.ReactNode;
  stats: { label: string; value: string; tone?: string }[];
  link: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="relative">
      <div className="flex items-center justify-between gap-3">
        <h1 className="hero-name">{name}</h1>
        {aside}
      </div>
      <div className="md:grid md:grid-cols-2 md:items-end md:gap-10">
      <div>
      <p className="font-display hero-number mt-1 tabular-nums text-ink">{formatNumber(close)}</p>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[17px] tabular-nums">
        {change !== null && (
          <span className={`font-semibold ${tone(change)}`}>
            <span aria-hidden="true">{arrow(change)} </span>
            {formatNumber(Math.abs(change))}（{formatPercent(Math.abs(pct ?? 0))}）
          </span>
        )}
        <span className="text-[13px] text-muted">{closeLabel}</span>
        <span className="ml-auto md:ml-0">{link}</span>
      </p>
      </div>
      <dl className="mt-7 flex divide-x divide-rule">
        {periods}
        {stats.map((x) => (
          <div key={x.label} className="min-w-0 flex-1 px-2.5 first:pl-0 last:pr-0">
            <dt className="truncate text-xs text-muted">{x.label}</dt>
            <dd className={`truncate text-[15px] font-semibold tracking-tight tabular-nums sm:text-[17px] ${x.tone ?? "text-ink"}`}>{x.value}</dd>
          </div>
        ))}
      </dl>
      </div>
    </div>
  );
}
