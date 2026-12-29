"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import GlassCard from "@/components/GlassCard";
import {
  FLOWS,
  STOCK_METRICS,
  TILE_METRICS,
  defaultSets,
  parseSets,
  readPick,
  type PickCard,
  type PickData,
} from "@/lib/metrics/industryPicks";
import type { GroupsDoc } from "@/lib/types";

const KEY = "hyper:analysis-picks";

const tone = (v: number | undefined) =>
  v === undefined ? "text-ink" : v > 0 ? "text-price-up" : v < 0 ? "text-price-down" : "text-price-flat";

// groups.json is large (all listed stocks), so it is fetched once, only when a set or the picker needs it
let groupsPromise: Promise<GroupsDoc> | null = null;
function loadGroups(): Promise<GroupsDoc> {
  groupsPromise ??= fetch("/data/groups.json").then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json() as Promise<GroupsDoc>;
  });
  return groupsPromise;
}

// `edit` is the index of the set being changed (absent when adding a new one); `keep` carries the
// chosen metric names to the next stock, so switching stocks keeps the three metrics
type Step =
  | { step: "sets" }
  | { step: "source" }
  | { step: "group"; edit?: number; keep?: string[] }
  | { step: "stock"; group: string; edit?: number; keep?: string[] }
  | { step: "metrics"; group: string; code: string; chosen: string[]; edit?: number }
  | { step: "track"; chosen: string[]; edit?: number };

const metricOf = (id: string) => id.split(":")[2];

function Card({ c, index }: { c: PickCard; index: number }) {
  return (
    <GlassCard tile index={index} className="p-0">
      <div className="flex h-full w-full flex-col gap-1 p-3 sm:p-4">
        <span title={c.label} className="line-clamp-1 text-xs leading-snug text-muted sm:text-[13px]">{c.label}</span>
        <span
          className={`mt-auto block whitespace-nowrap font-display text-lg font-semibold leading-tight tracking-tight tabular-nums sm:text-[24px] ${tone(c.sign)}`}
        >
          {c.value}
          {c.unit && <span className="ml-0.5 text-xs font-medium sm:text-sm">{c.unit}</span>}
        </span>
        {c.sub && <span className="block truncate text-[11px] tabular-nums text-ink-soft sm:text-xs">{c.sub}</span>}
      </div>
    </GlassCard>
  );
}

// 看分析 top module: sets of three cards the reader builds with 修改產業資訊, from the 產業地圖 data
// (族群 -> 股票 -> three metrics) or the 產業追蹤 data. Kept in this browser.
export default function IndustryPicks({
  data,
  text,
}: {
  data: Omit<PickData, "stocks">;
  text: Record<string, string>;
}) {
  const tr = (k: string, v?: Record<string, string | number>) =>
    (text[k] ?? k).replace(/\{(\w+)\}/g, (_, n: string) => String(v?.[n] ?? ""));
  const [sets, setSets] = useState<string[][]>(() => defaultSets(data.tiles));
  const [groups, setGroups] = useState<GroupsDoc | null>(null);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState<Step | null>(null);

  useEffect(() => {
    try {
      const v = parseSets(JSON.parse(localStorage.getItem(KEY) ?? "null"));
      if (v) setSets(v);
    } catch {
      // storage blocked or malformed: defaults
    }
  }, []);

  const needGroups = sheet !== null || sets.some((s) => s.some((id) => id.startsWith("s:")));
  useEffect(() => {
    if (!needGroups || groups) return;
    loadGroups().then(setGroups, () => setFailed(true));
  }, [needGroups, groups]);

  useEffect(() => {
    if (sheet === null) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheet(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheet]);

  const save = (next: string[][]) => {
    setSets(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // storage blocked: the choice lasts for this visit
    }
  };

  const full: PickData = { ...data, stocks: groups?.stocks ?? null };
  const read = (id: string) => readPick(id, full, tr);
  const commit = (ids: string[], edit?: number) => {
    save(edit === undefined ? [...sets, ids] : sets.map((s, k) => (k === edit ? ids : s)));
    setSheet(edit === undefined ? { step: "sets" } : null);
  };
  // open an existing set at the step where it was built, with its three choices selected
  const startEdit = (i: number) => {
    const s = sets[i];
    if (s.every((id) => id.startsWith("s:"))) {
      const code = s[0].split(":")[1];
      const group = groups?.groups.find((g) => g.kind !== "tag" && g.members.includes(code))?.key ?? "";
      setSheet({ step: "metrics", group, code, chosen: s, edit: i });
    } else {
      setSheet({ step: "track", chosen: s, edit: i });
    }
  };

  const row = "flex w-full items-center justify-between gap-3 py-3 text-left";
  const toggle = (chosen: string[], id: string) =>
    chosen.includes(id) ? chosen.filter((x) => x !== id) : chosen.length < 3 ? [...chosen, id] : chosen;

  // plain render helpers, not components: a component defined here would remount on every
  // render and reset the sheet's scroll position at each tap
  const choice = (id: string, chosen: string[], label: string, onPick: (c: string[]) => void) => {
    const on = chosen.includes(id);
    const c = read(id);
    return (
      <li key={id}>
        <button
          type="button"
          aria-pressed={on}
          disabled={!on && chosen.length >= 3}
          onClick={() => onPick(toggle(chosen, id))}
          className={`${row} disabled:opacity-40`}
        >
          <span className="min-w-0">
            <span className="block text-sm font-medium text-ink">{label}</span>
            {c && (
              <span className={`block text-xs tabular-nums ${tone(c.sign)}`}>
                {c.value}
                {c.unit && ` ${c.unit}`}
              </span>
            )}
          </span>
          <span
            aria-hidden="true"
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs ${on ? "border-brand bg-brand text-white" : "border-rule"}`}
          >
            {on ? chosen.indexOf(id) + 1 : ""}
          </span>
        </button>
      </li>
    );
  };

  const body = () => {
    if (!sheet) return null;
    const back = (to: Step) => (
      <button type="button" onClick={() => setSheet(to)} className="mb-2 text-sm text-brand">
        ‹ {tr("picks_back")}
      </button>
    );
    const done = (chosen: string[], edit?: number) => (
      <button
        type="button"
        disabled={chosen.length !== 3}
        onClick={() => commit(chosen, edit)}
        className="sticky bottom-0 mt-4 w-full rounded-xl bg-brand py-2.5 text-sm font-medium text-white disabled:opacity-40"
      >
        {tr("picks_done")}
      </button>
    );
    switch (sheet.step) {
      case "sets":
        return (
          <>
            {sets.length === 0 && <p className="py-3 text-sm text-ink-soft">{tr("picks_empty")}</p>}
            <ul className="divide-y divide-rule">
              {sets.map((s, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-3">
                  <span className="min-w-0 text-sm text-ink">
                    {s.map((id) => read(id)?.label ?? id).join("、")}
                  </span>
                  <span className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(i)}
                      className="rounded-full bg-paper px-3 py-1 text-xs text-brand"
                    >
                      {tr("picks_modify")}
                    </button>
                    <button
                      type="button"
                      onClick={() => save(sets.filter((_, k) => k !== i))}
                      className="rounded-full bg-paper px-3 py-1 text-xs text-ink-soft hover:text-ink"
                    >
                      {tr("picks_delete")}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setSheet({ step: "source" })}
              className="mt-4 w-full rounded-xl bg-brand py-2.5 text-sm font-medium text-white"
            >
              {tr("picks_add")}
            </button>
          </>
        );
      case "source":
        return (
          <>
            {back({ step: "sets" })}
            <ul className="divide-y divide-rule">
              {(["map", "track"] as const).map((src) => (
                <li key={src}>
                  <button
                    type="button"
                    onClick={() => setSheet(src === "map" ? { step: "group" } : { step: "track", chosen: [] })}
                    className={row}
                  >
                    <span>
                      <span className="block text-sm font-medium text-ink">{tr(`picks_source_${src}`)}</span>
                      <span className="block text-xs text-muted">{tr(`picks_source_${src}_desc`)}</span>
                    </span>
                    <span aria-hidden="true" className="text-muted">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        );
      case "group": {
        const { edit, keep } = sheet;
        return (
          <>
            {back(edit === undefined ? { step: "source" } : { step: "sets" })}
            <h4 className="text-xs font-semibold text-muted">{tr("picks_step_group")}</h4>
            {!groups ? (
              <p className="py-3 text-sm text-ink-soft">{tr(failed ? "picks_failed" : "picks_loading")}</p>
            ) : (
              <ul className="divide-y divide-rule">
                {groups.groups
                  .filter((g) => g.kind !== "tag")
                  .map((g) => (
                    <li key={g.key}>
                      <button type="button" onClick={() => setSheet({ step: "stock", group: g.key, edit, keep })} className={row}>
                        <span className="text-sm text-ink">{g.name}</span>
                        <span className="text-xs text-muted">
                          {tr("picks_count", { count: g.count })} ›
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </>
        );
      }
      case "stock": {
        const { edit, keep } = sheet;
        const g = groups?.groups.find((x) => x.key === sheet.group);
        return (
          <>
            {back({ step: "group", edit, keep })}
            <h4 className="text-xs font-semibold text-muted">
              {g?.name} · {tr("picks_step_stock")}
            </h4>
            <ul className="divide-y divide-rule">
              {(g?.members ?? []).map((code) => (
                <li key={code}>
                  <button
                    type="button"
                    onClick={() =>
                      setSheet({ step: "metrics", group: sheet.group, code, chosen: (keep ?? []).map((m) => `s:${code}:${m}`), edit })
                    }
                    className={row}
                  >
                    <span className="text-sm text-ink">
                      {groups?.stocks[code]?.name ?? code}
                      <span className="ml-1.5 text-xs tabular-nums text-muted">{code}</span>
                    </span>
                    <span aria-hidden="true" className="text-muted">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        );
      }
      case "metrics": {
        const { group, code, chosen, edit } = sheet;
        const g = groups?.stocks[code];
        const keep = chosen.map(metricOf);
        // back from a set opened for editing goes to the list; "換股票" keeps the chosen metrics
        const otherStock: Step = group ? { step: "stock", group, edit, keep } : { step: "group", edit, keep };
        return (
          <>
            {back(edit === undefined ? otherStock : { step: "sets" })}
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-xs font-semibold text-muted">
                {g?.name ?? code} · {tr("picks_step_metrics", { n: chosen.length })}
              </h4>
              <button type="button" onClick={() => setSheet(otherStock)} className="shrink-0 text-xs text-brand">
                {tr("picks_change_stock")} ›
              </button>
            </div>
            <ul className="divide-y divide-rule">
              {STOCK_METRICS.map((m) =>
                choice(`s:${code}:${m}`, chosen, tr(`pm_${m}`), (c) => setSheet({ step: "metrics", group, code, chosen: c, edit })),
              )}
            </ul>
            {done(chosen, edit)}
          </>
        );
      }
      case "track": {
        const { chosen, edit } = sheet;
        const pick = (c: string[]) => setSheet({ step: "track", chosen: c, edit });
        return (
          <>
            {back(edit === undefined ? { step: "source" } : { step: "sets" })}
            <h4 className="text-xs font-semibold text-muted">{tr("picks_step_track", { n: chosen.length })}</h4>
            <section className="mt-2">
              <h5 className="sticky -top-5 bg-surface py-1.5 text-xs font-semibold text-muted">{tr("pt_heading_leaders")}</h5>
              <ul className="divide-y divide-rule">
                {(["top", "bottom"] as const).map((k) => (
                  choice(`a:${k}`, chosen, tr(`pt_attr_${k}`), pick)
                ))}
              </ul>
            </section>
            <section className="mt-2">
              <h5 className="sticky -top-5 bg-surface py-1.5 text-xs font-semibold text-muted">{tr("pt_heading_flows")}</h5>
              <ul className="divide-y divide-rule">
                {FLOWS.map((k) => (
                  choice(`f:${k}`, chosen, tr(`pt_${k}`), pick)
                ))}
              </ul>
            </section>
            {TILE_METRICS.map((m) => (
              <section key={m} className="mt-2">
                <h5 className="sticky -top-5 bg-surface py-1.5 text-xs font-semibold text-muted">{tr(`pt_heading_${m}`)}</h5>
                <ul className="divide-y divide-rule">
                  {data.tiles.map((t) => (
                    choice(`t:${t.key}:${m}`, chosen, t.name, pick)
                  ))}
                </ul>
              </section>
            ))}
            {done(chosen, edit)}
          </>
        );
      }
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-xs text-muted">{sets.length > 0 && tr("picks_hint")}</p>
        <button
          type="button"
          onClick={() => setSheet({ step: "sets" })}
          className="shrink-0 rounded-full bg-brand px-4 py-1.5 text-sm font-medium text-white"
        >
          {tr("picks_edit")}
        </button>
      </div>
      {sets.length === 0 ? (
        <p className="text-sm text-ink-soft">{tr("picks_empty")}</p>
      ) : (
        sets.map((s, i) => (
          <div
            key={i}
            role="button"
            tabIndex={0}
            onClick={() => startEdit(i)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                startEdit(i);
              }
            }}
            aria-label={tr("picks_modify_set", { labels: s.map((id) => read(id)?.label ?? id).join("、") })}
            className="grid w-full cursor-pointer grid-cols-3 gap-2.5 rounded-2xl text-left sm:gap-3"
          >
            {s.map((id, k) => {
              const c = read(id);
              return c ? <Card key={`${k}-${id}`} c={c} index={k} /> : <div key={`${k}-${id}`} />;
            })}
          </div>
        ))
      )}
      {sheet !== null &&
        createPortal(
          <div className="view-dim fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setSheet(null)}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="picks-title"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[80vh] w-full max-w-md sheet-in overflow-y-auto rounded-t-3xl bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:rounded-3xl"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 id="picks-title" className="font-semibold text-ink">
                  {tr("picks_edit")}
                </h3>
                <button
                  type="button"
                  onClick={() => setSheet(null)}
                  className="rounded-full px-3 py-1 text-sm text-ink-soft hover:text-ink"
                >
                  {tr("picks_close")}
                </button>
              </div>
              {body()}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
