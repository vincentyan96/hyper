"use client";

import { useState } from "react";

import FigureCell, { figureTone } from "@/components/FigureCell";
import type { Figure } from "@/lib/metrics/figures";
import { MAX_PICKS, setSlot, togglePick } from "@/lib/metrics/picks";
import { usePicks } from "@/lib/metrics/usePicks";
import { useDisclosure } from "@/lib/useDisclosure";

export interface PicksText {
  /** "{module}" is filled in */
  edit: string;
  /** "{n}" of three are picked */
  count: string;
  full: string;
  done: string;
  reset: string;
  empty: string;
  sections: string;
  /** names of the left, middle and right place */
  slots: string[];
  slot_hint: string;
}

// The middle of a folded module (spec M18): up to three of its figures. Tapping it opens the list of
// every figure in the module; 完成 folds the list and shows the picked ones. With `slots` each place is
// changed on its own: tapping the left one picks for the left.
export default function ModulePicks({
  id,
  title,
  figures,
  defaults,
  slots = false,
  text,
}: {
  id: string;
  title: string;
  figures: Figure[];
  defaults: string[];
  slots?: boolean;
  text: PicksText;
}) {
  const { picks, save } = usePicks(id, defaults);
  const { open, setOpen, body } = useDisclosure(false);
  const [slot, setSlotIndex] = useState(0);
  const [full, setFull] = useState(false);
  const byId = new Map(figures.map((f) => [f.id, f]));
  // a figure with no number today is left out of the row, and kept in the choice
  const shown = picks.map((p) => byId.get(p));
  const sections = [...new Set(figures.map((f) => f.section))];
  const [section, setSection] = useState(sections[0]);

  const start = (i: number) => {
    const f = shown[i] ?? shown.find(Boolean);
    if (f) setSection(f.section);
    setSlotIndex(i);
    setFull(false);
    setOpen(true);
  };
  const choose = (figure: string) => {
    if (slots) {
      save(setSlot(picks, slot, figure));
      return;
    }
    const next = togglePick(picks.filter((p) => byId.has(p)), figure);
    setFull(next.full);
    if (!next.full) save(next.picks);
  };

  const cell = "block min-w-0 flex-1 px-3 text-left first:pl-0 last:pr-0";
  const pickedCount = picks.filter((p) => byId.has(p)).length;
  return (
    <div>
      {!open &&
        (slots ? (
          <div className="view-fade flex divide-x divide-rule">
            {shown.map((f, i) => (
              <button key={i} type="button" className={`${cell} min-h-11`} onClick={() => start(i)} aria-label={text.slot_hint.replace("{slot}", text.slots[i])}>
                {f ? <FigureCell figure={f} /> : <span className="text-xs text-muted">{text.slots[i]}</span>}
              </button>
            ))}
          </div>
        ) : (
          <button type="button" onClick={() => start(0)} aria-label={text.edit.replace("{module}", title)} className="view-fade flex min-h-11 w-full divide-x divide-rule">
            {pickedCount ? (
              shown.map((f) => f && (
                <span key={f.id} className={cell}>
                  <FigureCell figure={f} />
                </span>
              ))
            ) : (
              <span className="self-center text-sm text-muted">{text.empty}</span>
            )}
          </button>
        ))}
      <div {...body}>
        <div className="space-y-3 rounded-xl bg-paper p-3">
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
              <p aria-live="polite" className={`text-sm ${full ? "font-semibold text-brand" : "text-ink-soft"}`}>
                {full ? text.full : text.count.replace("{n}", String(pickedCount)).replace("{max}", String(MAX_PICKS))}
              </p>
            )}
            <span className="flex shrink-0 items-center gap-1">
              <button type="button" onClick={() => { setFull(false); save(defaults); }} className="min-h-9 px-2 text-sm text-muted hover:text-ink">
                {text.reset}
              </button>
              <button type="button" onClick={() => setOpen(false)} className="min-h-9 rounded-full bg-brand px-4 text-sm font-semibold text-white">
                {text.done}
              </button>
            </span>
          </div>
          {sections.length > 1 && (
            <div role="tablist" aria-label={text.sections} className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-0.5">
              {sections.map((s) => (
                <button key={s} type="button" role="tab" aria-selected={s === section} onClick={() => setSection(s)} className={`min-h-9 shrink-0 whitespace-nowrap rounded-full px-3 text-xs ${s === section ? "bg-ink font-semibold text-surface" : "bg-surface text-ink-soft"}`}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <ul className="grid max-h-[22rem] grid-cols-2 gap-1.5 overflow-y-auto overscroll-contain">
            {figures.filter((f) => f.section === section).map((f) => {
              const at = picks.indexOf(f.id);
              const on = slots ? picks[slot] === f.id : at >= 0;
              return (
                <li key={f.id} className="min-w-0">
                  <button type="button" aria-pressed={on} onClick={() => choose(f.id)} className={`flex h-full min-h-14 w-full items-start gap-2 rounded-lg bg-surface p-2.5 text-left ring-1 ring-inset ${on ? "ring-2 ring-brand" : "ring-rule"}`}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs leading-snug text-ink-soft">{f.label}</span>
                      <span className={`block truncate text-sm font-semibold tabular-nums ${figureTone(f.sign)}`}>
                        {f.value}
                        {f.unit && <span className="ml-0.5 text-xs font-medium">{f.unit}</span>}
                      </span>
                      {f.sub && <span className="block truncate text-xs tabular-nums text-muted">{f.sub}</span>}
                    </span>
                    <span aria-hidden="true" className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${at >= 0 ? "bg-brand text-white" : "ring-1 ring-inset ring-rule"}`}>
                      {at >= 0 ? (slots ? text.slots[at][0] : at + 1) : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
