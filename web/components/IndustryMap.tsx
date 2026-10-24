"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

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
// (nothing is remembered); switching updates the line under the title, the legend, and shows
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
      <p className="text-sm font-medium text-ink">
        {text.showing.replace("{mode}", text.modes[mode])}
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
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft"
        aria-label={text.showing.replace("{mode}", text.modes[mode])}
      >
        {text.legend[mode].map((l) => (
          <li key={l.tone} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`inline-block size-2.5 rounded-sm ${SWATCH[l.tone]}`}
            />
            {l.text}
          </li>
        ))}
      </ul>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {sortTiles(map.industries, mode).map((row) => (
          <li
            key={row.industry}
            className={`rounded-xl p-3 ring-1 ring-inset ${TONE[tileTone(row, mode)]}`}
          >
            <p className="truncate text-sm font-semibold">{row.industry}</p>
            <p className="mt-0.5 text-[15px] font-semibold tabular-nums">
              {valueText(tileValue(row, mode))}
            </p>
            <p className="text-xs text-muted">
              {text.count.replace("{count}", String(row.count))}
            </p>
          </li>
        ))}
      </ul>
      {map.themes && map.themes.length > 0 && (
        <div className="space-y-2 pt-2">
          <h3 className="text-sm font-semibold text-ink">{text.themes_title.replace("{groups}", String(map.themes.length))}</h3>
          <p className="text-xs leading-relaxed text-muted">{text.themes_note}</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {sortTiles(map.themes, mode).map((row) => (
              <li
                key={row.key}
                className={`space-y-1 rounded-xl p-3 ring-1 ring-inset ${TONE[tileTone(row, mode)]}`}
              >
                <p className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold">{row.industry}</span>
                  <span className="text-[15px] font-semibold tabular-nums">
                    {valueText(tileValue(row, mode))}
                  </span>
                </p>
                {row.note && (
                  <p className="text-xs text-muted">{row.note}</p>
                )}
                <p className="text-xs leading-relaxed text-ink-soft">
                  {row.members.map((m, i) => (
                    <span key={m.code}>
                      {i > 0 && "、"}
                      {m.covered ? (
                        <Link
                          href={`/stock/${m.code}/`}
                          className="text-brand hover:underline"
                        >
                          {m.name}
                        </Link>
                      ) : (
                        m.name
                      )}
                    </span>
                  ))}
                </p>
                <p className="text-xs text-muted">
                  {text.themes_count.replace("{total}", String(row.members.length)).replace("{count}", String(row.count))}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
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
