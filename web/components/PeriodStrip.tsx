"use client";

import { useEffect, useState } from "react";

import { DEFAULT_PERIOD, parsePeriod } from "@/lib/periods";
import { SAVED_EVENT, onSettingsChange, readSetting, writeSetting } from "@/lib/settings";
import { signBar, signTone } from "@/lib/tone";

const KEY = "hyper:period";

export interface PeriodCell {
  days: number;
  /** e.g. 近 1 個月 */
  label: string;
  value: number;
  /** the number as shown, without its unit (the title carries it) */
  text: string;
  /** a second figure under it, e.g. the change in percent */
  sub?: string;
  /** shown under the row while this period is chosen, e.g. where it falls among past ones */
  detail?: React.ReactNode;
}

export interface DayPoint {
  date: string;
  value: number;
  text: string;
}

// The three look-back periods (lib/periods.ts), always side by side under one line that sums them up.
// Tapping one turns the daily chart and the detail below to that period; no number is ever hidden
// behind the choice, which is kept in this browser and shared by every panel. Totals over longer spans
// are larger by nature, so they are written out, not drawn on one scale.
export default function PeriodStrip({ title, lead, hint, cells, days }: {
  title: string;
  lead?: string;
  hint: string;
  cells: PeriodCell[];
  /** daily amounts, oldest first; the chart shows as many as the chosen period has */
  days?: { label: string; points: DayPoint[] };
}) {
  const [chosen, setChosen] = useState(DEFAULT_PERIOD);
  useEffect(() => {
    const read = () => setChosen(parsePeriod(readSetting(KEY)));
    read();
    // the panels on the other tabs follow at once
    window.addEventListener(SAVED_EVENT, read);
    const stop = onSettingsChange(read);
    return () => {
      window.removeEventListener(SAVED_EVENT, read);
      stop();
    };
  }, []);
  const cell = cells.find((c) => c.days === chosen) ?? cells[0];
  if (!cell) return null;
  const points = days?.points.slice(-cell.days) ?? [];
  // the zero line moves with the data, so amounts all on one side use the whole height
  const up = Math.max(...points.map((p) => p.value), 0);
  const down = Math.max(...points.map((p) => -p.value), 0);
  const span = up + down || 1;
  const zero = (up / span) * 100;
  const short = (iso: string) => iso.slice(5).replace("-", "/");
  return (
    <section className="space-y-4 rounded-xl bg-paper p-4">
      <div className="space-y-1">
        <h4 className="text-xs text-muted">{title}</h4>
        {lead && <p className="text-[15px] font-medium leading-snug text-ink">{lead}</p>}
      </div>
      <div role="radiogroup" aria-label={hint} className="-mx-1.5 grid grid-cols-3 gap-1.5">
        {cells.map((c) => {
          const on = c.days === cell.days;
          return (
            <button
              key={c.days}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setChosen(c.days);
                writeSetting(KEY, String(c.days));
              }}
              className={`min-w-0 rounded-xl px-2 py-2 text-left ring-inset transition-shadow ${on ? "bg-surface ring-2 ring-brand" : "bg-surface/60 ring-1 ring-rule"}`}
            >
              <span className={`block whitespace-nowrap text-xs ${on ? "font-semibold text-ink" : "text-muted"}`}>{c.label}</span>
              <span className={`mt-0.5 block whitespace-nowrap text-[15px] font-semibold tracking-tight tabular-nums sm:text-[17px] ${signTone(c.value)}`}>{c.text}</span>
              {c.sub && <span className={`block text-xs tabular-nums ${signTone(c.value)}`}>{c.sub}</span>}
            </button>
          );
        })}
      </div>
      {days && points.length > 0 && (
        <figure className="space-y-2">
          <figcaption className="text-xs text-muted">{days.label}</figcaption>
          <div className={`relative flex h-24 items-stretch ${points.length > 20 ? "gap-px" : "gap-1"}`} role="img" aria-label={`${days.label}，${cell.label}`}>
            <span aria-hidden="true" className="absolute inset-x-0 h-px bg-rule" style={{ top: `${zero}%` }} />
            {points.map((p) => (
              <span key={p.date} title={`${p.date} ${p.text}`} className="relative flex-1">
                <span
                  className={`absolute inset-x-0 mx-auto max-w-8 rounded-[2px] ${signBar(p.value)}`}
                  style={{ height: `${(Math.abs(p.value) / span) * 100}%`, ...(p.value >= 0 ? { bottom: `${100 - zero}%` } : { top: `${zero}%` }) }}
                />
              </span>
            ))}
          </div>
          <div className="flex justify-between text-xs tabular-nums text-muted">
            <span>{short(points[0].date)}</span>
            <span>{short(points[points.length - 1].date)}</span>
          </div>
        </figure>
      )}
      {cell.detail}
    </section>
  );
}
