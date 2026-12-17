"use client";

import { Children, useState } from "react";

// A grid of tiles; tapping one shows its panel under the grid, tapping it again hides it.
// Tiles and panels are rendered on the server and passed in, in the same order.
export default function TilePicker({
  tiles,
  children,
  initial = null,
  hint,
}: {
  tiles: { key: string; label: string; node: React.ReactNode }[];
  children: React.ReactNode;
  initial?: number | null;
  /** shown under the grid while no tile is open */
  hint?: string;
}) {
  const [open, setOpen] = useState<number | null>(initial);
  const panels = Children.toArray(children);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {tiles.map((tile, i) => (
          <button
            key={tile.key}
            type="button"
            aria-expanded={open === i}
            aria-controls={`tile-panel-${tile.key}`}
            title={tile.label}
            onClick={() => setOpen(open === i ? null : i)}
            className="min-w-0 rounded-xl border border-transparent bg-paper p-3 text-left transition-colors hover:border-rule aria-expanded:border-brand aria-expanded:bg-brand/5"
          >
            {tile.node}
          </button>
        ))}
      </div>
      {open === null
        ? hint && <p className="text-xs text-muted">{hint}</p>
        : (
            <div id={`tile-panel-${tiles[open].key}`} className="rounded-xl border border-rule p-3">
              {panels[open]}
            </div>
          )}
    </div>
  );
}
