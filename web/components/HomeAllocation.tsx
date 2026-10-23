import type { Allocation } from "@/lib/allocation/allocation";
import { formatPercent } from "@/lib/format";

// Home "參考持股比例" tab: cash share, then a stacked bar and list of cash / Taiwan / US.
// Segments are told apart by their labels and brand tone steps, not red/green (price colours).
const PARTS = [
  { key: "cash", tone: "bg-brand/25" },
  { key: "tw", tone: "bg-brand/60" },
  { key: "us", tone: "bg-brand" },
] as const;

export default function HomeAllocation({
  allocation,
  text,
}: {
  allocation: Allocation;
  text: Record<
    "cash_title" | "split_title" | "cash" | "tw" | "us" | "mock" | "disclaimer",
    string
  >;
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-paper p-4">
        <p className="text-[13px] text-muted">{text.cash_title}</p>
        <p className="mt-1 font-display text-[26px] font-semibold tabular-nums tracking-tight text-ink">
          {formatPercent(allocation.cash)}
        </p>
      </div>

      <div className="space-y-3">
        <p className="text-[13px] text-muted">{text.split_title}</p>
        <div
          className="flex h-3 overflow-hidden rounded-full bg-paper"
          aria-hidden="true"
        >
          {PARTS.map((p) => (
            <span
              key={p.key}
              className={p.tone}
              style={{ width: `${allocation[p.key] * 100}%` }}
            />
          ))}
        </div>
        <ul className="divide-y divide-rule">
          {PARTS.map((p) => (
            <li
              key={p.key}
              className="flex items-center justify-between py-2.5 text-sm"
            >
              <span className="flex items-center gap-2 text-ink">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${p.tone}`}
                  aria-hidden="true"
                />
                {text[p.key]}
              </span>
              <span className="tabular-nums text-ink">
                {formatPercent(allocation[p.key])}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-1 text-xs leading-relaxed text-muted">
        {allocation.mock && <p>{text.mock}</p>}
        <p>{text.disclaimer}</p>
      </div>
    </div>
  );
}
