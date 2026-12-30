interface Props {
  low: number;
  high: number;
  current: number;
  text: { low: string; high: string; current: string };
  labels: { low: string; high: string; now: string };
  /** the current value already stands above the bar, so only its dot is drawn */
  quiet?: boolean;
}

// One horizontal axis: past low — now — past high. Readable without any chart knowledge.
export default function RangeBar({ low, high, current, text, labels, quiet = false }: Props) {
  const pos =
    high > low
      ? Math.min(Math.max((current - low) / (high - low), 0), 1) * 100
      : 50;
  return (
    <div
      className={`space-y-2 ${quiet ? "pt-1" : "pt-6"}`}
      role="img"
      aria-label={`${labels.low} ${text.low}，${labels.now} ${text.current}，${labels.high} ${text.high}`}
    >
      <div
        className="relative h-2 rounded-full bg-rule"
        aria-hidden="true"
      >
        {/* near either end, anchor the label to that end so it stays inside the card */}
        {!quiet && <div
          className="absolute -top-6 whitespace-nowrap text-xs font-semibold text-brand"
          style={
            pos < 25
              ? { left: 0 }
              : pos > 75
                ? { right: 0 }
                : { left: `${pos}%`, transform: "translateX(-50%)" }
          }
        >
          {labels.now} {text.current}
        </div>}
        <div
          className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-surface bg-brand"
          style={{ left: `${pos}%` }}
        />
      </div>
      <div
        className="flex justify-between text-xs tabular-nums text-muted"
        aria-hidden="true"
      >
        <span>
          {labels.low} {text.low}
        </span>
        <span>
          {labels.high} {text.high}
        </span>
      </div>
    </div>
  );
}
