// Tile tone and value for the industry map (readability spec article 5). Pure functions.
import type { IndustryMapDoc, Zone } from "@/lib/types";

export type MapMode = "valuation" | "revenue_yoy" | "change";
export type MapTone = Zone | "up" | "down" | "flat" | "none";

/** Revenue growth within ±1% counts as about the same as a year ago. */
export const FLAT_BAND = 0.01;

type Row = IndustryMapDoc["industries"][number];

export function tileValue(row: Row, mode: MapMode): number | null {
  if (mode === "valuation") return row.valuation_median;
  if (mode === "revenue_yoy") return row.revenue_yoy_median;
  return row.change;
}

export function tileTone(row: Row, mode: MapMode): MapTone {
  if (mode === "valuation") return row.valuation_zone ?? "none";
  const v = tileValue(row, mode);
  if (v === null) return "none";
  const band = mode === "revenue_yoy" ? FLAT_BAND : 0;
  return v > band ? "up" : v < -band ? "down" : "flat";
}

/** Tiles in display order: by the selected value, highest first; missing values last. */
export function sortTiles<T extends Row>(rows: T[], mode: MapMode): T[] {
  return [...rows].sort((a, b) => {
    const va = tileValue(a, mode);
    const vb = tileValue(b, mode);
    if (va === null || vb === null)
      return va === null ? (vb === null ? 0 : 1) : -1;
    return vb - va;
  });
}
