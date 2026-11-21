// Server-rendered daily candles for a short period (the market page period tabs): red body when the
// day closed above its open, green below (Taiwan colours), with dashed lines at the period's high and
// low (labelled at the left edge) and both values below.
const W = 320;
const H = 132;
const PAD = 14;

export interface MiniCandle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export default function MiniCandles({
  candles,
  label,
  format,
  labels,
}: {
  candles: MiniCandle[];
  /** accessible description of the chart */
  label: string;
  format: (v: number) => string;
  labels: { high: string; low: string };
}) {
  if (candles.length < 2) return null;
  const lo = Math.min(...candles.map((c) => c.low));
  const hi = Math.max(...candles.map((c) => c.high));
  const span = hi - lo || 1;
  const step = W / candles.length;
  const body = Math.max(1.5, Math.min(step * 0.62, 14));
  const y = (v: number) => PAD + (1 - (v - lo) / span) * (H - 2 * PAD);
  return (
    <figure className="space-y-1.5">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-36 w-full">
        {(
          [
            [hi, labels.high, -3],
            [lo, labels.low, 10],
          ] as const
        ).map(([v, name, dy]) => (
          <g key={name} className="text-muted">
            <line x1={0} x2={W} y1={y(v)} y2={y(v)} stroke="currentColor" strokeWidth="0.75" strokeDasharray="3 3" />
            <text x={2} y={y(v) + dy} fontSize="9" fill="currentColor" className="tabular-nums">
              {name} {format(v)}
            </text>
          </g>
        ))}
        {candles.map((c, i) => {
          const cx = step * (i + 0.5);
          const tone = c.close > c.open ? "text-price-up" : c.close < c.open ? "text-price-down" : "text-price-flat";
          const top = y(Math.max(c.open, c.close));
          const h = Math.max(1, Math.abs(y(c.open) - y(c.close)));
          return (
            <g key={c.date} className={tone}>
              <title>{`${c.date} 開 ${format(c.open)} 高 ${format(c.high)} 低 ${format(c.low)} 收 ${format(c.close)}`}</title>
              <line x1={cx} x2={cx} y1={y(c.high)} y2={y(c.low)} stroke="currentColor" strokeWidth="1" />
              <rect
                x={cx - body / 2}
                y={top}
                width={body}
                height={h}
                rx={body > 4 ? 1 : 0}
                fill="currentColor"
              />
            </g>
          );
        })}
      </svg>
      <figcaption className="flex justify-between text-xs tabular-nums text-muted">
        <span>{candles[0].date.slice(5).replace("-", "/")}</span>
        <span>
          {labels.high} {format(hi)}　{labels.low} {format(lo)}
        </span>
        <span>{candles[candles.length - 1].date.slice(5).replace("-", "/")}</span>
      </figcaption>
    </figure>
  );
}
