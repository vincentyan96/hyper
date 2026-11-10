import type { Mood as MoodLevel } from "@/lib/status/moodRules";

// Line-drawn face per reading (spec: 😊 偏正面 / 😐 中性 / 😢 偏負面), in the style of a UI icon set
// rather than colour emoji. Coloured by reading: green smile, yellow flat mouth, red frown.
const COLORS: Record<MoodLevel, string> = { green: "text-good", yellow: "text-fair", red: "text-poor" };

const MOUTHS: Record<MoodLevel, string> = {
  green: "M8.5 13.5 Q12 16.8 15.5 13.5",
  yellow: "M8.8 14.6 H15.2",
  red: "M8.5 15.8 Q12 12.6 15.5 15.8",
};

/** The face alone, hidden from screen readers (the word always sits next to it). */
export default function MoodIcon({ level, size = 14 }: { level: MoodLevel; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`inline-block shrink-0 ${COLORS[level]}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
    >
      <circle cx={12} cy={12} r={9.6} />
      <circle cx={9} cy={9.6} r={1.15} fill="currentColor" stroke="none" />
      <circle cx={15} cy={9.6} r={1.15} fill="currentColor" stroke="none" />
      <path d={MOUTHS[level]} />
    </svg>
  );
}
