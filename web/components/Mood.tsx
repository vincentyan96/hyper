import MoodIcon from "@/components/MoodIcon";
import { getContent } from "@/lib/content";
import type { Mood as MoodLevel } from "@/lib/status/moodRules";

// 偏正面 / 中性 / 偏負面 next to a market number (rules in lib/status/moodRules.ts).
// The word is always shown with the face icon, so the meaning does not rest on the icon alone.
export default function Mood({
  level,
  compact = false,
}: {
  level: MoodLevel | null;
  /** face only, with the word kept for screen readers and the tooltip */
  compact?: boolean;
}) {
  if (!level) return null;
  const m = getContent().mood[level];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-ink-soft ${compact ? "" : "rounded-md border border-rule px-1.5 py-0.5"}`}
      title={m.word}
    >
      <MoodIcon level={level} size={14} />
      <span className={compact ? "sr-only" : undefined}>{m.word}</span>
    </span>
  );
}

/** A title with its face and word right beside it, and an optional one-line reason underneath. */
export function MoodTitle({
  title,
  level,
  reason,
  className = "text-sm text-ink-soft",
}: {
  title: React.ReactNode;
  level: MoodLevel | null | undefined;
  reason?: string;
  className?: string;
}) {
  return (
    <>
      <span className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${className}`}>
        {title}
        <Mood level={level ?? null} />
      </span>
      {level && reason && <span className="mt-0.5 block text-xs text-muted">{reason}</span>}
    </>
  );
}
