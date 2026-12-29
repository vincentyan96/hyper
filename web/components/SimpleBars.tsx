// Server-rendered vertical bars for a handful of categories (years, quarters, metrics): one or two
// series side by side, each bar labelled with its value, an optional dashed reference line, and a
// legend when there are two series. Numbers only; no judgement in the colours.
export interface BarSeries {
  name: string;
  /** CSS colour, e.g. var(--color-portfolio) */
  color: string;
  values: (number | null)[];
}

const W = 320;
const H = 120;
const TOP = 14; // room for value labels
const BOTTOM = 16; // room for category labels

export default function SimpleBars({
  categories,
  series,
  format,
  label,
  reference,
  valueLabels = "all",
  baseline = "zero",
}: {
  categories: string[];
  series: BarSeries[];
  /** value label above each bar */
  format: (v: number) => string;
  /** accessible description */
  label: string;
  reference?: { value: number; text: string };
  /** value labels: on every bar (default), or only the first and last category */
  valueLabels?: "all" | "ends";
  /** "zero": bars start at 0 (default); "fit": the axis starts just below the lowest value, so small
   * differences (a margin moving between 53% and 68%) show; the axis is then not at zero */
  baseline?: "zero" | "fit";
}) {
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  if (all.length === 0 || categories.length === 0) return null;
  const lowest = Math.min(...all);
  const highest = Math.max(...all);
  const fit = baseline === "fit" && lowest > 0;
  const max = fit ? highest : Math.max(...all, reference?.value ?? 0, 0);
  const min = fit ? Math.max(0, lowest - (highest - lowest) * 0.25 - highest * 0.02) : Math.min(...all, 0);
  const base = fit ? min : 0;
  const span = max - min || 1;
  const plot = H - TOP - BOTTOM;
  const y = (v: number) => TOP + ((max - v) / span) * plot;
  const slot = W / categories.length;
  const gap = series.length > 1 ? 2 : 0;
  const barW = Math.min(28, (slot * 0.7 - gap * (series.length - 1)) / series.length);
  const groupW = barW * series.length + gap * (series.length - 1);
  // with two series in a narrow slot only the first series is labelled (the other in its tooltip)
  const crowded = series.length > 1 && slot < 56;
  const labelled = (i: number, k: number) =>
    (valueLabels === "all" || i === 0 || i === categories.length - 1) && (!crowded || k === 0);
  return (
    <figure className="space-y-1.5">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-32 w-full">
        <line x1={0} x2={W} y1={y(base)} y2={y(base)} stroke="var(--color-rule)" strokeWidth="1" />
        {reference && (
          <g className="text-muted">
            <line x1={0} x2={W} y1={y(reference.value)} y2={y(reference.value)} stroke="currentColor" strokeWidth="0.75" strokeDasharray="3 3" />
            <text x={W / 2} y={y(reference.value) - 3} fontSize="9" textAnchor="middle" fill="currentColor">
              {reference.text}
            </text>
          </g>
        )}
        {categories.map((c, i) => {
          const x0 = slot * i + (slot - groupW) / 2;
          return (
            <g key={c}>
              {series.map((s, k) => {
                const v = s.values[i];
                if (v === null || v === undefined) return null;
                const x = x0 + k * (barW + gap);
                const top = Math.min(y(v), y(base));
                const h = Math.max(1, Math.abs(y(v) - y(base)));
                return (
                  <g key={s.name}>
                    <title>{`${c} ${s.name} ${format(v)}`}</title>
                    <rect x={x} y={top} width={barW} height={h} rx={barW > 6 ? 2 : 0} fill={s.color} className={v >= base ? "grow-y" : "grow-y-down"} style={{ "--i": i } as React.CSSProperties} />
                    {labelled(i, k) && (
                      <text
                        x={x + barW / 2}
                        y={v >= 0 ? top - 3 : top + h + 9}
                        fontSize="8.5"
                        textAnchor="middle"
                        fill="var(--color-ink-soft)"
                        className="tabular-nums"
                      >
                        {format(v)}
                      </text>
                    )}
                  </g>
                );
              })}
              <text x={slot * i + slot / 2} y={H - 3} fontSize="9" textAnchor="middle" fill="var(--color-muted)">
                {c}
              </text>
            </g>
          );
        })}
      </svg>
      {series.length > 1 && (
        <figcaption className="flex flex-wrap justify-center gap-x-4 text-xs text-muted">
          {series.map((s) => (
            <span key={s.name} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
