"use client";

import { useState } from "react";

import FigureCell, { figureTone } from "@/components/FigureCell";
import { useFinish } from "@/components/ModuleCard";
import type { Figure } from "@/lib/metrics/figures";
import { MAX_PICKS, setSlot, togglePick } from "@/lib/metrics/picks";
import { usePicks } from "@/lib/metrics/usePicks";

export interface PicksText {
  /** "{n}" of three are picked */
  count: string;
  full: string;
  done: string;
  reset: string;
  empty: string;
  sections: string;
  /** names of the left, middle and right place */
  slots: string[];
}

interface Props {
  id: string;
  figures: Figure[];
  defaults: string[];
  text: PicksText;
}

// The numbers on a module's card (spec M18): up to three of its figures, picked in PicksEditor.
export default function ModulePicks({ id, figures, defaults, text }: Props) {
  const { picks } = usePicks(id, defaults);
  // a figure with no number today is left out of the row, and kept in the choice
  const shown = picks.flatMap((p) => figures.find((f) => f.id === p) ?? []);
  if (shown.length === 0) return <p className="text-sm text-muted">{text.empty}</p>;
  return (
    <div className="flex divide-x divide-rule">
      {shown.map((f, i) => (
        <div key={f.id} className="figure min-w-0 flex-1 px-2.5 first:pl-0 last:pr-0" style={{ "--i": i } as React.CSSProperties}>
          <FigureCell figure={f} />
        </div>
      ))}
    </div>
  );
}

// Every figure of the module to choose from. With `slots` each place on the card is set on its own.
export function PicksEditor({ id, figures, defaults, slots = false, text }: Props & { slots?: boolean }) {
  const { picks, save } = usePicks(id, defaults);
  const finish = useFinish();
  const [slot, setSlotIndex] = useState(0);
  // counts the refused taps, so each one shakes the line that says why
  const [full, setFull] = useState(0);
  const has = (p: string) => figures.some((f) => f.id === p);
  const sections = [...new Set(figures.map((f) => f.section))];
  const [section, setSection] = useState(() => figures.find((f) => picks.includes(f.id))?.section ?? sections[0]);
  const choose = (figure: string) => {
    if (slots) {
      save(setSlot(picks, slot, figure));
      return;
    }
    const next = togglePick(picks.filter(has), figure);
    setFull((n) => (next.full ? n + 1 : 0));
    if (!next.full) save(next.picks);
  };
  const pickedCount = picks.filter(has).length;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        {slots ? (
          <div className="flex gap-1">
            {text.slots.map((name, i) => (
              <button key={name} type="button" aria-pressed={slot === i} onClick={() => setSlotIndex(i)} className={`min-h-9 min-w-9 rounded-full px-3 text-sm ${slot === i ? "bg-ink font-semibold text-surface" : "text-ink-soft"}`}>
                {name}
              </button>
            ))}
          </div>
        ) : (
          <p key={full} aria-live="polite" className={`text-sm ${full ? "nudge " : ""}${full ? "font-semibold text-brand" : "text-ink-soft"}`}>
            {full ? text.full : text.count.replace("{n}", String(pickedCount)).replace("{max}", String(MAX_PICKS))}
          </p>
        )}
        <span className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={() => { setFull(0); save(defaults); }} className="min-h-9 px-2 text-sm text-muted hover:text-ink">
            {text.reset}
          </button>
          <button type="button" onClick={finish} className="min-h-9 rounded-full bg-button px-4 text-sm font-semibold text-on-button">
            {text.done}
          </button>
        </span>
      </div>
      {sections.length > 1 && (
        <div role="tablist" aria-label={text.sections} className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-0.5">
          {sections.map((s) => (
            <button key={s} type="button" role="tab" aria-selected={s === section} onClick={() => setSection(s)} className={`min-h-9 shrink-0 whitespace-nowrap rounded-full px-3 text-xs ${s === section ? "bg-ink font-semibold text-surface" : "bg-paper text-ink-soft"}`}>
              {s}
            </button>
          ))}
        </div>
      )}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {figures.filter((f) => f.section === section && (!f.retired || picks.includes(f.id))).map((f) => {
          const at = picks.indexOf(f.id);
          const on = slots ? picks[slot] === f.id : at >= 0;
          return (
            <li key={f.id} className="min-w-0">
              <button type="button" aria-pressed={on} onClick={() => choose(f.id)} className={`flex h-full min-h-14 w-full items-start gap-2 rounded-xl bg-paper p-3 text-left ring-1 ring-inset ${on ? "ring-2 ring-brand" : "ring-rule"}`}>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs leading-snug text-ink-soft">{f.label}</span>
                  <span className={`block truncate text-sm font-semibold tabular-nums ${figureTone(f.sign)}`}>
                    {f.value}
                    {f.unit && <span className="ml-0.5 text-xs font-medium">{f.unit}</span>}
                  </span>
                  {f.sub && <span className="block truncate text-xs tabular-nums text-muted">{f.sub}</span>}
                </span>
                <span key={at >= 0 ? "on" : "off"} aria-hidden="true" className={`${at >= 0 ? "pop-in " : ""}mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${at >= 0 ? "bg-button text-on-button" : "ring-1 ring-inset ring-rule"}`}>
                  {at >= 0 ? (slots ? text.slots[at][0] : at + 1) : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
