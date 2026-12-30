// The figures a reader picks for the middle of a module (spec M18). Pure functions, no storage access.

/** A module shows at most this many figures. */
export const MAX_PICKS = 3;

export const picksKey = (module: string) => `hyper:picks:${module}`;

/** Saved ids, or null when nothing usable was saved. An empty list counts as nothing saved. */
export function parsePicks(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v) || !v.length || !v.every((x) => typeof x === "string")) return null;
    return [...new Set(v as string[])].slice(0, MAX_PICKS);
  } catch {
    return null;
  }
}

/** Tap on a figure: removes it when picked, adds it when there is room; `full` when there is none. */
export function togglePick(picks: readonly string[], id: string): { picks: string[]; full: boolean } {
  if (picks.includes(id)) return { picks: picks.filter((p) => p !== id), full: false };
  if (picks.length >= MAX_PICKS) return { picks: [...picks], full: true };
  return { picks: [...picks, id], full: false };
}

/** Put a figure in one slot (left / middle / right); a figure already in another slot changes places. */
export function setSlot(picks: readonly string[], slot: number, id: string): string[] {
  const from = picks.indexOf(id);
  const out = [...picks];
  if (from >= 0) out[from] = picks[slot];
  out[slot] = id;
  return out;
}
