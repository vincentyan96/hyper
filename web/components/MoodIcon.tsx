import type { Mood as MoodLevel } from "@/lib/status/moodRules";

// Three rising bars, like a signal-strength meter: 1 bar 偏負面, 2 bars 中性, 3 bars 偏正面.
// Drawn in the text colour only, so it never clashes with the red-up / green-down price colours.
const FILLED: Record<MoodLevel, number> = { red: 1, yellow: 2, green: 3 };

const BARS = [
  { x: 1, y: 8, h: 5 },
  { x: 6, y: 5, h: 8 },
  { x: 11, y: 1, h: 12 },
];

/** The meter alone, hidden from screen readers (the word always sits next to it). */
export default function MoodIcon({ level, size = 14 }: { level: MoodLevel; size?: number }) {
  const n = FILLED[level];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 15 14"
      width={(size * 15) / 14}
      height={size}
      className="inline-block shrink-0 text-ink"
      fill="currentColor"
    >
      {BARS.map((b, i) => (
        <rect key={b.x} x={b.x} y={b.y} width={3} height={b.h} rx={0.8} opacity={i < n ? 1 : 0.18} />
      ))}
    </svg>
  );
}
