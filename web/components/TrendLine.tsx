// A small server-rendered line for a short run of closes (the market page period tabs). The line
// takes the price colour of the period's change: red when the last close is above the first.
const W = 320;
const H = 120;
const PAD = 6;

export default function TrendLine({
  points,
  label,
  format,
  labels,
}: {
  points: { date: string; close: number }[];
  /** accessible description of the chart */
  label: string;
  format: (v: number) => string;
  labels: { high: string; low: string };
}) {
  if (points.length < 2) return null;
  const closes = points.map((p) => p.close);
  const lo = Math.min(...closes);
  const hi = Math.max(...closes);
  const span = hi - lo || 1;
  const x = (i: number) => (i / (points.length - 1)) * W;
  const y = (v: number) => PAD + (1 - (v - lo) / span) * (H - 2 * PAD);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.close).toFixed(1)}`).join("");
  const change = closes[closes.length - 1] - closes[0];
  const tone = change > 0 ? "text-price-up" : change < 0 ? "text-price-down" : "text-price-flat";
  return (
    <figure className="space-y-1.5">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className={`block h-32 w-full ${tone}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.18" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2={W} y1={y(closes[0])} y2={y(closes[0])} className="stroke-rule" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        <path d={`${line}L${W},${H}L0,${H}Z`} fill="url(#trend-fill)" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="flex justify-between text-xs tabular-nums text-muted">
        <span>{points[0].date.slice(5).replace("-", "/")}</span>
        <span>
          {labels.high} {format(hi)}　{labels.low} {format(lo)}
        </span>
        <span>{points[points.length - 1].date.slice(5).replace("-", "/")}</span>
      </figcaption>
    </figure>
  );
}
