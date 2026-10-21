import { Frown, Meh, Smile, type LucideIcon } from "lucide-react";

import type { Mood as MoodLevel } from "@/lib/status/moodRules";

// Face icon per reading; the colour follows the status tints (green / yellow / red).
const FACES: Record<MoodLevel, { Icon: LucideIcon; color: string }> = {
  green: { Icon: Smile, color: "text-status-low" },
  yellow: { Icon: Meh, color: "text-status-mid" },
  red: { Icon: Frown, color: "text-status-high" },
};

/** The face alone, hidden from screen readers (the word always sits next to it). */
export default function MoodIcon({ level, size = 14 }: { level: MoodLevel; size?: number }) {
  const { Icon, color } = FACES[level];
  return (
    <Icon
      size={size}
      aria-hidden="true"
      className={`inline-block shrink-0 align-[-0.15em] ${color}`}
    />
  );
}
