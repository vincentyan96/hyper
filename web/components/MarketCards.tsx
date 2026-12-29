"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import GlassCard from "@/components/GlassCard";
import MoodIcon from "@/components/MoodIcon";
import { METRIC_GROUPS, type MetricCard, type MetricGroup } from "@/lib/metrics/registry";
import type { Mood } from "@/lib/status/moodRules";

/** One indicator a top card can show: a metric from lib/metrics/registry with today's value. */
export type CardOption = MetricCard;

const KEY = "hyper:market-cards";

const tone = (v: number | undefined) =>
  v === undefined
    ? "text-ink"
    : v > 0
      ? "text-price-up"
      : v < 0
        ? "text-price-down"
        : "text-price-flat";
const subTone = (v: number | undefined) =>
  v === undefined ? "text-ink-soft" : tone(v);

function load(defaults: string[], ids: Set<string>): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (
      Array.isArray(v) &&
      v.length === defaults.length &&
      v.every((x) => typeof x === "string" && ids.has(x))
    )
      return v as string[];
  } catch {
    // storage blocked or malformed: defaults
  }
  return defaults;
}

// The three cards at the top of the market page. Tapping a card opens a list of the other
// indicators to put in its place; the choice is kept in this browser.
export default function MarketCards({
  options,
  defaults,
  moods,
  text,
  groups,
}: {
  options: CardOption[];
  defaults: string[];
  /** 偏正面 / 中性 / 偏負面 */
  moods: Record<Mood, string>;
  text: Record<"change" | "pick_title" | "close" | "reset" | "current", string>;
  /** picker section headings: 看重點 and the three 看分析 tabs */
  groups: Record<MetricGroup, string>;
}) {
  const byId = new Map(options.map((o) => [o.id, o]));
  const usable = defaults.filter((d) => byId.has(d));
  const [cards, setCards] = useState<string[]>(usable);
  const [picking, setPicking] = useState<number | null>(null);

  useEffect(() => setCards(load(usable, new Set(byId.keys()))), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (picking === null) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPicking(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [picking]);

  const save = (next: string[]) => {
    setCards(next);
    setPicking(null);
    try {
      if (next.join() === usable.join()) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // the choice still applies for this visit
    }
  };

  return (
    <>
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {cards.map((id, i) => {
          const o = byId.get(id);
          if (!o) return null;
          return (
            <GlassCard key={`${i}-${id}`} tile index={i} className="p-0">
              <button
                type="button"
                onClick={() => setPicking(i)}
                aria-label={text.change.replace("{label}", o.label)}
                className="flex h-full w-full flex-col gap-1 rounded-[inherit] p-3 text-left transition-opacity hover:opacity-80 sm:p-4"
              >
                <span className="flex w-full items-start justify-between gap-1">
                  <span title={o.label} className="line-clamp-1 text-xs leading-snug text-muted sm:text-[13px]">
                    {o.label}
                  </span>
                  {o.mood && (
                    <span title={moods[o.mood]}>
                      <MoodIcon level={o.mood} size={19} />
                      <span className="sr-only">{moods[o.mood]}</span>
                    </span>
                  )}
                </span>
                <span
                  className={`mt-auto block whitespace-nowrap font-display text-lg font-semibold leading-tight tracking-tight tabular-nums sm:text-[24px] ${tone(o.sign)}`}
                >
                  {o.value}
                  {o.unit && (
                    <span className="ml-0.5 text-xs font-medium sm:text-sm">
                      {o.unit}
                    </span>
                  )}
                </span>
                {o.sub && (
                  <span
                    className={`block text-[11px] tabular-nums sm:text-xs ${subTone(o.subSign)}`}
                  >
                    {o.sub}
                  </span>
                )}
              </button>
            </GlassCard>
          );
        })}
      </div>

      {/* portalled: the cards sit in an animated (stacking-context) container under the tab bar */}
      {picking !== null &&
        createPortal(
          <div
            className="view-dim fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center"
            onClick={() => setPicking(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="cards-pick-title"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[80vh] w-full max-w-md sheet-in overflow-y-auto rounded-t-3xl bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:rounded-3xl"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 id="cards-pick-title" className="font-semibold text-ink">
                  {text.pick_title}
                </h3>
                <button
                  type="button"
                  onClick={() => setPicking(null)}
                  className="rounded-full px-3 py-1 text-sm text-ink-soft hover:text-ink"
                >
                  {text.close}
                </button>
              </div>
              {METRIC_GROUPS.map((g) => {
                const list = options.filter((o) => o.group === g);
                if (!list.length) return null;
                return (
                  <section key={g} className="mb-3">
                    <h4 className="sticky -top-5 bg-surface py-1.5 text-xs font-semibold text-muted">
                      {groups[g]}
                    </h4>
                    <ul className="divide-y divide-rule">
                      {list.map((o) => {
                        const here = cards[picking] === o.id;
                        const elsewhere = !here && cards.includes(o.id);
                        return (
                          <li key={o.id}>
                            <button
                              type="button"
                              aria-pressed={here}
                              disabled={elsewhere}
                              autoFocus={here}
                              onClick={() =>
                                save(cards.map((c, k) => (k === picking ? o.id : c)))
                              }
                              className="flex w-full items-center justify-between gap-3 py-3 text-left disabled:opacity-40"
                            >
                              <span className="min-w-0">
                                <span className="block text-sm font-medium text-ink">
                                  {o.label}
                                </span>
                                <span
                                  className={`block text-xs tabular-nums ${tone(o.sign)}`}
                                >
                                  {o.value}
                                  {o.unit && ` ${o.unit}`}
                                </span>
                              </span>
                              <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                                {o.mood && <MoodIcon level={o.mood} size={19} />}
                                {(here || elsewhere) && (
                                  <span
                                    className={here ? "font-medium text-brand" : ""}
                                  >
                                    {text.current}
                                  </span>
                                )}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
              <button
                type="button"
                onClick={() => save(usable)}
                className="mt-4 w-full rounded-xl bg-paper py-2.5 text-sm text-ink-soft hover:text-ink"
              >
                {text.reset}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
