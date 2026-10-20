import { formatNumber, formatPrice } from "@/lib/format";
import type { VolumeProfile as Profile } from "@/lib/types";

// Volume by price as horizontal bars, highest price on top, with the bin holding the latest close
// marked (readability spec article 6). The sentence above says what the chart shows.
export default function VolumeProfile({
  profile,
  text,
}: {
  profile: Profile;
  text: Record<string, string>;
}) {
  const fill = (s: string, v: Record<string, string | number>) =>
    s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
  const max = Math.max(...profile.bins.map((b) => b.lots), 1);
  const bins = [...profile.bins].reverse();
  const isCurrent = (b: Profile["bins"][number], i: number) =>
    profile.last_close >= b.low && (profile.last_close < b.high || i === 0);
  return (
    <figure className="space-y-3">
      <p className="text-[15px] leading-relaxed text-ink">{text.intro}</p>
      <figcaption className="text-xs tabular-nums text-muted">
        {fill(text.period, {
          days: profile.days,
          start: profile.start,
          end: profile.end,
        })}
        {"　"}
        {fill(text.current, { price: formatPrice(profile.last_close) })}
      </figcaption>
      <ul
        className="space-y-0.5"
        aria-label={fill(text.aria, { days: profile.days })}
      >
        {bins.map((b, i) => {
          const current = isCurrent(b, i);
          return (
            <li
              key={b.low}
              className="grid grid-cols-[6.5rem_1fr_4.5rem] items-center gap-2 text-[11px] tabular-nums"
            >
              <span
                className={current ? "font-semibold text-ink" : "text-muted"}
              >
                {formatPrice(b.low)}–{formatPrice(b.high)}
              </span>
              <span className="relative h-3 rounded-sm bg-paper">
                <span
                  className={`absolute inset-y-0 left-0 rounded-sm ${current ? "bg-brand" : "bg-brand/35"}`}
                  style={{ width: `${(b.lots / max) * 100}%` }}
                />
              </span>
              <span
                className={`text-right ${current ? "font-semibold text-ink" : "text-ink-soft"}`}
              >
                {formatNumber(b.lots, 0)} {text.unit}
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
