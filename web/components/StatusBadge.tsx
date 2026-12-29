// Historical-position status as a badge: a tint plus words, never colour on the number (spec 2.2).
// Levels and words come from the pipeline (pipeline/config/indicator_rules.yaml).
export type StatusLevel = "low" | "mid" | "high" | "none";

const TONE: Record<StatusLevel, string> = {
  low: "bg-status-low/12 text-status-low",
  mid: "bg-status-mid/12 text-status-mid",
  high: "bg-status-high/12 text-status-high",
  none: "bg-status-none/10 text-status-none",
};

const DOT: Record<StatusLevel, string> = {
  low: "bg-status-low",
  mid: "bg-status-mid",
  high: "bg-status-high",
  none: "bg-status-none",
};

/** `quiet`: a dot and plain words, for lists where every row carries one. */
export default function StatusBadge({ level, text, quiet = false }: { level: StatusLevel; text: string; quiet?: boolean }) {
  if (quiet)
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-ink-soft">
        <span aria-hidden="true" className={`size-1.5 rounded-full ${DOT[level]}`} />
        {text}
      </span>
    );
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[level]}`}>
      {text}
    </span>
  );
}
