import type { MetricExplain } from "@/lib/types";

const STATUS_STYLE: Record<string, string> = {
  green: "bg-paper text-ink-soft ring-1 ring-inset ring-rule",
  yellow: "bg-paper text-ink-soft ring-1 ring-inset ring-rule",
  red: "bg-paper text-ink-soft ring-1 ring-inset ring-rule",
};

/** Tap a metric to read what it is, what this company's number means, and the light thresholds. */
export function MetricExplainBody({
  item,
  statusLabels,
  rulesLabel,
}: {
  item: MetricExplain;
  statusLabels?: Record<string, string>;
  rulesLabel?: string;
}) {
  return (
    <div className="space-y-1.5 rounded-xl bg-paper p-3 text-[13px] leading-relaxed text-ink-soft">
      <p>{item.what}</p>
      <p className="font-medium text-ink">{item.example}</p>
      {item.rules && item.rules.length > 0 && (
        <details className="pt-1">
          <summary className="cursor-pointer text-xs text-brand">
            {rulesLabel ?? "看算法"}
          </summary>
          <ul className="mt-1 space-y-0.5 text-xs text-muted">
            {item.status && statusLabels && (
              <li>
                <span
                  className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ${STATUS_STYLE[item.status]}`}
                >
                  {statusLabels[item.status]}
                </span>
              </li>
            )}
            {item.rules.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** A list of glossary entries, each opening in place (no script needed). */
export default function LearnList({
  title,
  items,
}: {
  title: string;
  items: MetricExplain[];
}) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted">{title}</p>
      <ul className="space-y-2">
        {items.map((it) => (
          <li key={it.key}>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm text-ink [&::-webkit-details-marker]:hidden">
                <QuestionMark />
                <span className="underline decoration-rule decoration-dotted underline-offset-4 group-open:decoration-brand">
                  {it.label ?? it.key}
                </span>
              </summary>
              <div className="mt-2">
                <MetricExplainBody item={it} />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function QuestionMark() {
  return (
    <span
      aria-hidden="true"
      className="flex size-4 shrink-0 items-center justify-center rounded-full border border-brand/40 text-[10px] font-semibold text-brand"
    >
      ?
    </span>
  );
}
