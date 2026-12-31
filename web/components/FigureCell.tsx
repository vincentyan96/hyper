import type { Figure } from "@/lib/metrics/figures";

export const figureTone = (v: number | undefined) =>
  v === undefined ? "text-ink" : v > 0 ? "text-price-up" : v < 0 ? "text-price-down" : "text-price-flat";
export const figureSubTone = (v: number | undefined) => (v === undefined ? "text-muted" : figureTone(v));

// One picked number: label, value with its unit, and a short second line.
export default function FigureCell({ figure: f }: { figure: Figure }) {
  return (
    <>
      <span className="block truncate text-xs text-muted">{f.label}</span>
      <span className={`mt-0.5 flex items-center text-[16px] font-semibold leading-snug sm:text-[18px] tracking-tight tabular-nums ${figureTone(f.sign)}`}>
        {f.dot && <span aria-hidden="true" className="mr-1.5 inline-block size-3 shrink-0 rounded-full" style={{ background: f.dot }} />}
        <span className="truncate">
          {f.value}
          {f.unit && <span className="ml-0.5 text-xs font-medium">{f.unit}</span>}
        </span>
      </span>
      {f.sub && <span className={`block truncate text-xs tabular-nums ${figureSubTone(f.subSign)}`}>{f.sub}</span>}
    </>
  );
}
