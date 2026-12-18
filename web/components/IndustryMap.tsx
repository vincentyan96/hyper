"use client";

import { useEffect, useState } from "react";

import StarNote from "@/components/StarNote";
import { formatPercent } from "@/lib/format";
import {
  type MapMode,
  type MapTone,
  sortTiles,
  tileTone,
  tileValue,
} from "@/lib/industry/map";
import type { IndustryMapDoc } from "@/lib/types";

export interface IndustryMapText {
  showing: string;
  switched: string;
  mode_label: string;
  count: string;
  none: string;
  themes_title: string;
  themes_note: string;
  themes_count: string;
  modes: Record<string, string>;
  legend: Record<string, { tone: string; text: string }[]>;
  /** ★ button name, the tiles' data note (same for every tile) and the disclaimer */
  about: string;
  tile_note: string;
  disclaimer: string;
}

const TONE: Record<MapTone, string> = {
  low: "bg-status-low/15 ring-status-low/40 text-ink",
  mid: "bg-status-mid/15 ring-status-mid/40 text-ink",
  high: "bg-status-high/15 ring-status-high/40 text-ink",
  up: "bg-price-up/12 ring-price-up/40 text-ink",
  down: "bg-price-down/12 ring-price-down/40 text-ink",
  flat: "bg-price-flat/10 ring-price-flat/30 text-ink",
  none: "bg-paper ring-rule text-muted",
};

const SWATCH: Record<string, string> = {
  low: "bg-status-low",
  mid: "bg-status-mid",
  high: "bg-status-high",
  up: "bg-price-up",
  down: "bg-price-down",
  flat: "bg-price-flat",
};

const MODES: MapMode[] = ["valuation", "revenue_yoy", "change"];

function signed(v: number) {
  return `${v > 0 ? "▲ +" : v < 0 ? "▼ -" : ""}${formatPercent(Math.abs(v))}`;
}

// Industry tiles coloured by the selected mode. Every visit starts on the valuation mode
// (nothing is remembered); switching updates the line under the title, the ★ colour key, and shows
// a short "switched to" notice (readability spec article 5).
export default function IndustryMap({
  map,
  text,
}: {
  map: IndustryMapDoc;
  text: IndustryMapText;
}) {
  const [mode, setMode] = useState<MapMode>("valuation");
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1800);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const choose = (m: MapMode) => {
    if (m === mode) return;
    setMode(m);
    setToast(text.switched.replace("{mode}", text.modes[m]));
  };
  const valueText = (v: number | null) =>
    v === null
      ? text.none
      : mode === "valuation"
        ? formatPercent(v)
        : signed(v);
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-1 text-sm font-medium text-ink">
        {text.showing.replace("{mode}", text.modes[mode])}
        {/* colour key, the tiles' data note and the disclaimer, folded behind the ★ */}
        <StarNote label={text.about} align="left">
          <span className="block font-medium text-ink">{text.modes[mode]}</span>
          <ul className="space-y-1">
            {text.legend[mode].map((l) => (
              <li key={l.tone} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`inline-block size-2.5 shrink-0 rounded-sm ${SWATCH[l.tone]}`}
                />
                {l.text}
              </li>
            ))}
          </ul>
          <span className="block">{text.tile_note}</span>
          <span className="block">{text.disclaimer}</span>
        </StarNote>
      </p>
      <div
        role="radiogroup"
        aria-label={text.mode_label}
        className="flex flex-wrap gap-2"
      >
        {MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={m === mode}
            onClick={() => choose(m)}
            className={`rounded-full border px-3 py-1 text-xs ${m === mode ? "border-brand bg-brand/10 font-semibold text-brand" : "border-rule text-ink-soft hover:text-ink"}`}
          >
            {text.modes[m]}
          </button>
        ))}
      </div>
      <ul className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
        {/* an industry without a number for this mode is left out (spec 0: missing data hidden) */}
        {sortTiles(map.industries, mode)
          .filter((row) => tileValue(row, mode) !== null)
          .map((row) => (
          <li
            key={row.industry}
            className={`min-w-0 rounded-lg px-2 py-1.5 ring-1 ring-inset ${TONE[tileTone(row, mode)]}`}
            title={row.industry}
          >
            <p className="truncate text-xs font-medium">{row.industry}</p>
            <p className="text-sm font-semibold tabular-nums">
              {valueText(tileValue(row, mode))}
            </p>
          </li>
          ))}
      </ul>
      <p
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4 sm:bottom-8"
      >
        {toast && (
          <span className="rounded-full bg-navy px-4 py-2 text-sm text-white shadow-lg">
            {toast}
          </span>
        )}
      </p>
    </div>
  );
}
