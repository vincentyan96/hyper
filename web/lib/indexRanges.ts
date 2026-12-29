// The periods of the index chart on the market page (IndexHero): daily closes for up to a year,
// weekly ones for five years. Pure functions.
export type ClosePoint = [date: string, close: number];

export const RANGES = [
  { key: "1m", days: 20 },
  { key: "3m", days: 60 },
  { key: "6m", days: 120 },
  { key: "1y", days: 250 },
  { key: "5y", days: null },
] as const;
export type RangeKey = (typeof RANGES)[number]["key"];

/** Points of one period, oldest first. A period of N days starts at the close N trading days ago. */
export function rangePoints(key: RangeKey, daily: ClosePoint[], weekly: ClosePoint[]): ClosePoint[] {
  const days = RANGES.find((r) => r.key === key)!.days;
  return days === null ? weekly : daily.slice(-(days + 1));
}

/** Change from the first point to point `i` as a fraction; null without a usable first point. */
export function changeTo(points: ClosePoint[], i: number): number | null {
  const first = points[0]?.[1];
  const now = points[i]?.[1];
  return first && now !== undefined ? now / first - 1 : null;
}

/** SVG path data for the line and the area under it, in a w x h box with `pad` above and below. */
export function linePaths(points: ClosePoint[], w: number, h: number, pad: number): { line: string; area: string; y: (v: number) => number } {
  const values = points.map((p) => p[1]);
  const lo = Math.min(...values);
  const span = Math.max(...values) - lo || 1;
  const y = (v: number) => pad + (1 - (v - lo) / span) * (h - 2 * pad);
  const step = w / Math.max(points.length - 1, 1);
  const line = points.map((p, i) => `${i ? "L" : "M"}${(i * step).toFixed(1)} ${y(p[1]).toFixed(1)}`).join("");
  return { line, area: `${line}L${w} ${h}L0 ${h}Z`, y };
}
