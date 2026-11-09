import type { Mood as MoodLevel } from "@/lib/status/moodRules";

// Face per reading (spec: 😊 偏正面 / 😐 中性 / 😢 偏負面). Emoji carry their own colour, so the
// face never clashes with the red-up / green-down price colours next to it.
const FACES: Record<MoodLevel, string> = {
  green: "😊",
  yellow: "😐",
  red: "😢",
};

/** The face alone, hidden from screen readers (the word always sits next to it). */
export default function MoodIcon({ level, size = 14 }: { level: MoodLevel; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 leading-none"
      style={{ fontSize: size }}
    >
      {FACES[level]}
    </span>
  );
}
