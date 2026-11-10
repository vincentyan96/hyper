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
