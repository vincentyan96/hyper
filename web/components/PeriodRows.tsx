import { signBar, signTone } from "@/lib/tone";

export interface PeriodRow {
  /** e.g. 近 5 日 */
  label: string;
  value: number;
  /** the number as shown */
  text: string;
  /** a second figure under it, e.g. the change in percent */
  sub?: string;
  /** a mark at the end of the row, e.g. the mood face */
  mark?: React.ReactNode;
}

// Every period at once, one bar each on a shared scale, growing left (down) or right (up) from the
// middle: 5 to 60 days are compared by looking, without tapping through them one at a time.
export default function PeriodRows({ title, rows }: { title: string; rows: PeriodRow[] }) {
  if (rows.length === 0) return null;
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1e-9);
  const marked = rows.some((r) => r.mark);
  return (
    <section className="space-y-1 border-t border-rule pt-4">
      <h4 className="text-[13px] font-medium text-muted">{title}</h4>
      <ul>
        {rows.map((r) => (
          <li key={r.label} className="flex min-h-10 items-center gap-3 text-[15px]">
            <span className="w-[4.25rem] shrink-0 whitespace-nowrap text-ink-soft">{r.label}</span>
            <span aria-hidden="true" className="relative h-2.5 min-w-0 flex-1">
              <span className="absolute -inset-y-1.5 left-1/2 w-px bg-rule" />
              <span
                className={`absolute inset-y-0 rounded-full ${r.value >= 0 ? "grow-x left-1/2" : "grow-x-left right-1/2"} ${signBar(r.value)}`}
                style={{ width: `max(3px, ${(Math.abs(r.value) / max) * 50}%)` }}
              />
            </span>
            <span className={`shrink-0 whitespace-nowrap text-right font-semibold leading-tight tabular-nums ${signTone(r.value)}`} style={{ minWidth: "6.25rem" }}>
              {r.text}
              {r.sub && <span className="block text-xs font-normal">{r.sub}</span>}
            </span>
            {marked && <span className="flex w-4 shrink-0 justify-end">{r.mark}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
