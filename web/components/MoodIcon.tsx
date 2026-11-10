import type { Mood as MoodLevel } from "@/lib/status/moodRules";

// A small three-zone gauge (偏負面 left / 中性 middle / 偏正面 right) with a needle. It is drawn in
// the text colour only, so it never clashes with the red-up / green-down price colours next to it.
const ZONES: Record<MoodLevel, { arc: number; needle: [number, number] }> = {
  red: { arc: 0, needle: [6.8, 9] },
  yellow: { arc: 1, needle: [12, 6] },
  green: { arc: 2, needle: [17.2, 9] },
};

const ARCS = [
  "M3 12 A9 9 0 0 1 6.97 4.54",
  "M8.06 3.91 A9 9 0 0 1 15.94 3.91",
  "M17.03 4.54 A9 9 0 0 1 21 12",
];

/** The gauge alone, hidden from screen readers (the word always sits next to it). */
export default function MoodIcon({ level, size = 14 }: { level: MoodLevel; size?: number }) {
  const z = ZONES[level];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 14"
      width={(size * 24) / 14}
      height={size}
      className="inline-block shrink-0 text-ink"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
    >
      {ARCS.map((d, i) => (
        <path key={d} d={d} strokeWidth={2.4} opacity={i === z.arc ? 1 : 0.2} />
      ))}
      <line x1={12} y1={12} x2={z.needle[0]} y2={z.needle[1]} strokeWidth={1.6} />
      <circle cx={12} cy={12} r={1.6} fill="currentColor" stroke="none" />
    </svg>
  );
}
