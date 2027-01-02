"use client";

import { useEffect, useState } from "react";

import { figureTone } from "@/components/FigureCell";
import { DivergingBars } from "@/components/MiniBars";
import { formatSignedPercent } from "@/lib/format";
import type { FlowWeek, WeekTile } from "@/lib/metrics/figures";
import { onSettingsChange, readSetting, writeSetting } from "@/lib/settings";

const TILES = "hyper:week-tiles";
const BARS = "hyper:week-bars";
const DEFAULT_TILES = ["taiex", "spx", "sox"];

/** Three different tiles, or the default ones. */
export function parseTiles(raw: string | null, ids: string[]): string[] {
  const saved = (raw ?? "").split(",");
  if (saved.length === 3 && new Set(saved).size === 3 && saved.every((s) => ids.includes(s))) return saved;
  return [...new Set([...DEFAULT_TILES.filter((d) => ids.includes(d)), ...ids])].slice(0, 3);
}

// 本週事件 (spec M14): three index tiles, each switchable, and the week's daily flows of one item with
// the total underneath. Both choices are kept in this browser, apart from the module's picked figures.
export default function WeekBoard({ tiles, flows, text }: {
  tiles: WeekTile[];
  flows: FlowWeek[];
  text: { moves: string; change: string; flows: string; total: string; total_change: string; weekdays: string };
}) {
  const ids = tiles.map((t) => t.key).join(",");
  const [picked, setPicked] = useState(() => parseTiles(null, ids.split(",")));
  const [bar, setBar] = useState<string>(flows[0]?.key ?? "");
  useEffect(() => {
    const read = () => {
      setPicked(parseTiles(readSetting(TILES), ids.split(",")));
      setBar((b) => readSetting(BARS) ?? b);
    };
    read();
    return onSettingsChange(read);
  }, [ids]);
  const flow = flows.find((f) => f.key === bar) ?? flows[0];
  const weekday = (iso: string) => text.weekdays[(new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7];
  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h3 className="text-[17px] font-semibold text-ink">{text.moves}</h3>
        <div className="grid grid-cols-3 gap-2">
          {picked.map((key, i) => {
            const t = tiles.find((x) => x.key === key);
            if (!t) return null;
            return (
              <div key={i} className="relative min-w-0 space-y-1 rounded-xl bg-paper p-3">
                <p className="flex items-center justify-between gap-1 text-xs text-muted">
                  <span className="truncate">{t.label}</span>
                  <svg aria-hidden="true" width="8" height="14" viewBox="0 0 8 14" className="shrink-0">
                    <path d="M1 5l3-3 3 3M1 9l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </p>
                <p className={`text-lg font-semibold tabular-nums ${t.price ? figureTone(t.change) : "text-ink"}`}>
                  {formatSignedPercent(t.change)}
                </p>
                <p className="truncate text-xs tabular-nums text-ink-soft">{t.level}</p>
                {/* the phone's own list over the whole tile; a tile already shown changes places */}
                <select
                  aria-label={text.change.replace("{label}", t.label)}
                  value={key}
                  onChange={(e) => {
                    const next = [...picked];
                    const from = next.indexOf(e.target.value);
                    if (from >= 0) next[from] = key;
                    next[i] = e.target.value;
                    setPicked(next);
                    writeSetting(TILES, next.join(","));
                  }}
                  className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
                >
                  {tiles.map((o) => (
                    <option key={o.key} value={o.key}>{o.label}</option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </section>
      {flow && (
        <section className="space-y-3 rounded-xl bg-paper p-4">
          <div role="radiogroup" aria-label={text.flows} className="-mx-4 flex gap-1.5 overflow-x-auto px-4">
            {flows.map((f) => (
              <button
                key={f.key}
                type="button"
                role="radio"
                aria-checked={f.key === flow.key}
                onClick={() => {
                  setBar(f.key);
                  writeSetting(BARS, f.key);
                }}
                className={`min-h-9 shrink-0 whitespace-nowrap rounded-full px-3 text-xs ${f.key === flow.key ? "bg-ink font-semibold text-surface" : "bg-surface text-ink-soft"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <DivergingBars
            label={flow.label}
            rows={flow.days.map((d) => ({ label: `${Number(d.date.slice(5, 7))}/${Number(d.date.slice(8))} ${weekday(d.date)}`, value: d.value, text: d.text }))}
          />
          <p className="flex items-baseline justify-between border-t border-rule pt-3 text-sm text-ink-soft">
            {flow.balance ? text.total_change : text.total}
            <span className={`text-lg font-semibold tabular-nums ${figureTone(flow.sign)}`}>
              {flow.total}
              <span className="ml-1 text-xs font-medium">{flow.unit}</span>
            </span>
          </p>
        </section>
      )}
    </div>
  );
}
