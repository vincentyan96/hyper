// Historical-position status as a badge: a tint plus words, never colour on the number (spec 2.2).
// Levels and words come from the pipeline (pipeline/config/indicator_rules.yaml).
export type StatusLevel = "low" | "mid" | "high" | "none";

const TONE: Record<StatusLevel, string> = {
  low: "bg-status-low/12 text-status-low ring-status-low/25",
  mid: "bg-status-mid/12 text-status-mid ring-status-mid/25",
  high: "bg-status-high/12 text-status-high ring-status-high/25",
  none: "bg-status-none/10 text-status-none ring-status-none/20",
};

export default function StatusBadge({ level, text }: { level: StatusLevel; text: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONE[level]}`}>
      {text}
    </span>
  );
}
