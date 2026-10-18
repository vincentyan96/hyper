// Portfolio allocation slices for the donut chart. Pure functions.

// Validated categorical order (dataviz reference palette, light mode, on #f7f6f3):
// worst adjacent CVD ΔE 9.1, normal-vision ΔE 19.6. Four hues are below 3:1
// contrast, so the chart always ships with a labelled legend table.
export const SLICE_COLORS = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6"];
export const OTHER_COLOR = "#a8a6a0";
export const MAX_SLICES = SLICE_COLORS.length;

export interface Part {
  key: string; // entity id: stock code or industry name
  label: string;
  value: number;
}

export interface AllocationSlice extends Part {
  color: string;
  share: number;
}

/**
 * Sort by value, keep the largest MAX_SLICES, fold the rest into "other".
 * Colors follow the entity, not its rank: kept entities get palette slots in
 * the order they first appear in `parts` (holding order), so re-sorting by
 * value or a price change does not repaint them.
 */
export function allocationSlices(parts: Part[], otherLabel: string): AllocationSlice[] {
  const merged = new Map<string, Part>();
  for (const p of parts) {
    if (!(p.value > 0)) continue;
    const prev = merged.get(p.key);
    merged.set(p.key, prev ? { ...prev, value: prev.value + p.value } : { ...p });
  }
  const all = [...merged.values()];
  const total = all.reduce((s, p) => s + p.value, 0);
  if (total <= 0) return [];

  const byValue = [...all].sort((a, b) => b.value - a.value);
  const needsOther = byValue.length > MAX_SLICES;
  const kept = new Set(byValue.slice(0, needsOther ? MAX_SLICES - 1 : MAX_SLICES).map((p) => p.key));
  const colorOf = new Map([...merged.keys()].filter((k) => kept.has(k)).map((k, i) => [k, SLICE_COLORS[i]]));

  const slices: AllocationSlice[] = byValue
    .filter((p) => kept.has(p.key))
    .map((p) => ({ ...p, color: colorOf.get(p.key)!, share: p.value / total }));
  if (needsOther) {
    const rest = byValue.filter((p) => !kept.has(p.key)).reduce((s, p) => s + p.value, 0);
    slices.push({ key: "__other__", label: otherLabel, value: rest, color: OTHER_COLOR, share: rest / total });
  }
  return slices;
}
