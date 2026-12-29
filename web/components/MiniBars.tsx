// Small horizontal bar charts for the stock page, drawn with plain elements (no chart library):
// every bar has its value written next to it, so the chart never carries meaning on its own.

export interface BarRow {
  label: string;
  value: number;
  /** the number as shown */
  text: string;
}

/** Bars growing left (negative) or right (positive) from a centre line; red up, green down. */
export function DivergingBars({ rows, label }: { rows: BarRow[]; label: string }) {
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1e-9);
  return (
    <ul aria-label={label} className="space-y-1.5">
      {rows.map((r) => {
        const w = (Math.abs(r.value) / max) * 50;
        const tone = r.value > 0 ? "bg-price-up" : r.value < 0 ? "bg-price-down" : "bg-rule";
        const textTone = r.value > 0 ? "text-price-up" : r.value < 0 ? "text-price-down" : "text-ink";
        return (
          <li key={r.label} className="grid grid-cols-[3.5rem_1fr_4.5rem] items-center gap-2 text-sm">
            <span className="text-xs text-muted">{r.label}</span>
            <span aria-hidden="true" className="relative h-3">
              <span className="absolute inset-y-0 left-1/2 w-px bg-rule" />
              <span
                className={`absolute inset-y-0 rounded-sm ${r.value >= 0 ? "grow-x" : "grow-x-left"} ${tone}`}
                style={r.value >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }}
              />
            </span>
            <span className={`text-right font-semibold tabular-nums ${textTone}`}>{r.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Amounts side by side on one scale (all ≥ 0), e.g. cash against borrowings. */
export function AmountBars({ rows, label }: { rows: (BarRow & { color: string })[]; label: string }) {
  const max = Math.max(...rows.map((r) => r.value), 1e-9);
  return (
    <ul aria-label={label} className="space-y-1.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[5.5rem_1fr_5.5rem] items-center gap-2 text-sm">
          <span className="text-xs text-muted">{r.label}</span>
          <span aria-hidden="true" className="h-3 rounded-sm bg-paper">
            <span className="grow-x block h-full rounded-sm" style={{ width: `${(r.value / max) * 100}%`, background: r.color }} />
          </span>
          <span className="text-right text-xs font-medium tabular-nums text-ink">{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** One share (0–1) on a bar with marks at the given cut-offs, e.g. borrowings ÷ total assets. */
export function ShareBar({ value, marks, scale, label }: { value: number; marks: number[]; scale: number; label: string }) {
  const pos = (v: number) => `${Math.min(v / scale, 1) * 100}%`;
  return (
    <span role="img" aria-label={label} className="relative mt-1.5 block h-2 rounded-full bg-paper">
      <span className="grow-x absolute inset-y-0 left-0 rounded-full bg-ink-soft/60" style={{ width: pos(value) }} />
      {marks.map((m) => (
        <span key={m} aria-hidden="true" className="absolute -inset-y-0.5 w-px bg-muted" style={{ left: pos(m) }} />
      ))}
    </span>
  );
}
