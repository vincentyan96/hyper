interface Props {
  percentile: number;
  lowBelow: number;
  highAbove: number;
  labels: { low: string; mid: string; high: string };
}

// Horizontal scale 0–100% with the low / mid / high zones and a marker at the current percentile.
export default function PercentileBar({
  percentile,
  lowBelow,
  highAbove,
  labels,
}: Props) {
  const pos = Math.min(Math.max(percentile, 0), 1) * 100;
  return (
    <div aria-hidden="true" className="pt-1">
      <div className="relative h-1.5 bg-rule">
        <div
          className="absolute inset-y-0 bg-ink/10"
          style={{
            left: `${lowBelow * 100}%`,
            width: `${(highAbove - lowBelow) * 100}%`,
          }}
        />
        <div
          className="absolute -top-1.5 h-4.5 w-0.5 -translate-x-1/2 bg-accent"
          style={{ left: `${pos}%` }}
        />
      </div>
      <div
        className="mt-2 grid text-xs text-muted"
        style={{
          gridTemplateColumns: `${lowBelow}fr ${highAbove - lowBelow}fr ${1 - highAbove}fr`,
        }}
      >
        <span>{labels.low}</span>
        <span className="text-center">{labels.mid}</span>
        <span className="text-right">{labels.high}</span>
      </div>
      {/* where the zones change, so a reader can see why a value is "middle" or "high" */}
      <div className="relative mt-1 h-3 text-[10px] tabular-nums text-muted">
        <span
          className="absolute -translate-x-1/2"
          style={{ left: `${lowBelow * 100}%` }}
        >
          {Math.round(lowBelow * 100)}%
        </span>
        <span
          className="absolute -translate-x-1/2"
          style={{ left: `${highAbove * 100}%` }}
        >
          {Math.round(highAbove * 100)}%
        </span>
      </div>
    </div>
  );
}
