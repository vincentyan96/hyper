"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";

import { formatNumber } from "@/lib/format";
import { type Holding, averageCost, removeCode, setShares, setTotal, upsertHolding, validTotal } from "@/lib/portfolio/holdings";

type Named = { name: string };

const LOT = 1000;
const MAX_HITS = 6;

const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? `{${k}}`));

/** Digits typed in a share field -> a whole number, or null when empty. */
const parseShares = (s: string): number | null => {
  const d = s.replace(/[^\d]/g, "");
  return d ? Number(d) : null;
};

/** A typed amount -> whole NT$, null when empty or zero. */
const parseTotal = (s: string): number | null => validTotal(Number(s.replace(/[^\d]/g, ""))) ?? null;
const totalText = (v: number | undefined) => (v === undefined ? "" : String(v));
/** "均價 612.50 元", worked out from the amount and shares; empty when either is missing. */
const averageText = (h: Holding, text: Record<string, string>) => {
  const avg = averageCost(h);
  return avg === null ? "" : fill(text.track_manage_average, { avg: formatNumber(avg, 2) });
};

/** Codes and names matching what was typed (code prefix or part of the name). */
export function searchQuotes<T extends Named>(quotes: Record<string, T>, query: string, skip: Set<string> = new Set()) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return Object.entries(quotes)
    .filter(([code, v]) => !skip.has(code) && (code.toLowerCase().startsWith(q) || v.name.toLowerCase().includes(q)))
    .slice(0, MAX_HITS);
}

function ShareRow({
  h,
  name,
  text,
  onSet,
  onTotal,
  onDelete,
}: {
  h: Holding;
  name: string;
  text: Record<string, string>;
  onSet: (shares: number) => void;
  onTotal: (total: number | null) => void;
  /** zero: the count was set to 0 (asks with the zero wording) */
  onDelete: (zero: boolean) => void;
}) {
  const shown = h.shares ? String(h.shares) : "";
  const [value, setValue] = useState(shown);
  const [total, setTotalValue] = useState(totalText(h.total));
  const id = useId();
  const totalId = useId();
  useEffect(() => setValue(shown), [shown]);
  useEffect(() => setTotalValue(totalText(h.total)), [h.total]);
  const commitTotal = () => {
    const v = parseTotal(total);
    // left empty on an older record: its average cost stays
    if (v === (h.total ?? null)) return setTotalValue(totalText(h.total));
    onTotal(v);
  };

  const commit = () => {
    const n = parseShares(value);
    if (n === null || n === h.shares) return setValue(shown);
    if (n === 0) {
      setValue(shown); // stays as it was when the delete is cancelled
      return onDelete(true);
    }
    onSet(n);
  };
  const step = (d: number) => {
    const n = (h.shares ?? 0) + d;
    if (n <= 0) onDelete(true);
    else onSet(n);
  };

  const icon = "flex size-9 shrink-0 items-center justify-center rounded-lg border border-rule text-ink-soft hover:text-ink";
  return (
    <li className="space-y-2 py-3">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm text-ink">
          <span className="mr-1.5 tabular-nums text-muted">{h.code}</span>
          {name}
        </span>
        {h.shares === null && (
          <span className="shrink-0 rounded-full bg-fair/15 px-2 py-0.5 text-[11px] text-ink-soft">
            {text.track_manage_unfilled}
          </span>
        )}
        <button
          type="button"
          aria-label={`${text.track_manual_delete}：${name}`}
          className="rounded-lg p-2 text-muted hover:text-ink"
          onClick={() => onDelete(false)}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" className={icon} aria-label={`${text.track_manage_minus}：${name}`} onClick={() => step(-LOT)} disabled={h.shares === null}>
          <Minus size={16} aria-hidden="true" />
        </button>
        <label htmlFor={id} className="sr-only">
          {fill(text.track_manage_shares_of, { name })}
        </label>
        <input
          id={id}
          inputMode="numeric"
          placeholder={text.track_manage_unfilled}
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className="h-9 min-w-0 flex-1 rounded-lg border border-rule bg-surface px-3 text-right text-base tabular-nums text-ink placeholder:text-muted"
        />
        <span className="shrink-0 text-xs text-muted">{text.track_manage_unit}</span>
        <button type="button" className={icon} aria-label={`${text.track_manage_plus}：${name}`} onClick={() => step(LOT)}>
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="flex items-center gap-2 pl-11 pr-11">
        <label htmlFor={totalId} className="shrink-0 text-xs text-muted">
          {text.track_manage_total}
        </label>
        <input
          id={totalId}
          inputMode="numeric"
          placeholder={text.track_manage_total_none}
          value={total}
          onChange={(e) => setTotalValue(e.target.value.replace(/[^\d]/g, ""))}
          onBlur={commitTotal}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className="h-9 min-w-0 flex-1 rounded-lg border border-rule bg-surface px-3 text-right text-base tabular-nums text-ink placeholder:text-muted"
        />
        <span className="shrink-0 text-xs text-muted">{text.track_manage_total_unit}</span>
      </div>
      {averageCost(h) !== null && (
        <p className="pr-11 text-right text-xs tabular-nums text-muted">{averageText(h, text)}</p>
      )}
    </li>
  );
}

function AddRow<T extends Named>({
  quotes,
  held,
  text,
  onAdd,
}: {
  quotes: Record<string, T>;
  held: Set<string>;
  text: Record<string, string>;
  onAdd: (h: Holding) => void;
}) {
  const [query, setQuery] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [shares, setShares] = useState("");
  const [total, setTotalValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ids = { stock: useId(), shares: useId(), total: useId() };
  const hits = code ? [] : searchQuotes(quotes, query, held);

  const add = () => {
    if (!code) return setError(text.track_manual_pick);
    const n = parseShares(shares);
    if (!n) return setError(text.track_manual_bad_shares);
    onAdd({ code, shares: n, total: parseTotal(total) ?? undefined });
    setQuery("");
    setCode(null);
    setShares("");
    setTotalValue("");
    setError(null);
  };

  const input = "h-10 w-full rounded-lg border border-rule bg-surface px-3 text-base tabular-nums text-ink placeholder:text-muted";
  return (
    <div className="space-y-2 rounded-xl bg-paper p-3">
      <p className="text-[13px] font-medium text-ink">{text.track_manual_add}</p>
      <div className="space-y-1">
        <label htmlFor={ids.stock} className="text-[13px] text-muted">
          {text.track_manual_stock}
        </label>
        <input
          id={ids.stock}
          type="search"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setCode(null);
            setQuery(e.target.value);
          }}
          className={input}
        />
        {query.trim() && !code && (
          <ul className="divide-y divide-rule rounded-lg bg-surface">
            {hits.length === 0 ? (
              <li className="px-3 py-2 text-sm text-muted">{text.track_manual_none}</li>
            ) : (
              hits.map(([c, v]) => (
                <li key={c}>
                  <button
                    type="button"
                    className="block w-full px-3 py-2 text-left text-sm text-ink hover:bg-paper"
                    onClick={() => {
                      setCode(c);
                      setQuery(`${c} ${v.name}`);
                    }}
                  >
                    <span className="mr-1.5 tabular-nums text-muted">{c}</span>
                    {v.name}
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <label htmlFor={ids.shares} className="text-[13px] text-muted">
            {text.track_manual_shares}
          </label>
          <input
            id={ids.shares}
            inputMode="numeric"
            value={shares}
            onChange={(e) => setShares(e.target.value.replace(/[^\d]/g, ""))}
            className={`${input} text-right`}
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <label htmlFor={ids.total} className="text-[13px] text-muted">
            {text.track_manage_total}
          </label>
          <input
            id={ids.total}
            inputMode="numeric"
            placeholder={text.track_manage_total_optional}
            value={total}
            onChange={(e) => setTotalValue(e.target.value.replace(/[^\d]/g, ""))}
            className={`${input} text-right`}
          />
        </div>
        <button type="button" className="h-10 shrink-0 rounded-lg bg-navy px-4 text-sm font-medium text-white" onClick={add}>
          {text.track_manage_add}
        </button>
      </div>
      {parseShares(shares) && parseTotal(total) ? (
        <p className="text-right text-xs tabular-nums text-muted">
          {averageText({ code: "", shares: parseShares(shares), total: parseTotal(total) ?? undefined }, text)}
        </p>
      ) : null}
      {error && (
        <p role="alert" className="text-sm text-ink-soft">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * 管理持股: the holdings list, where a holding can be added, deleted, or given a new share count or
 * amount paid (the average cost follows). Edits are saved at once, so the tracker above recalculates
 * while the sheet is open.
 */
export default function HoldingsManager<T extends Named>({
  list,
  quotes,
  text,
  onChange,
}: {
  list: Holding[];
  quotes: Record<string, T>;
  text: Record<string, string>;
  onChange: (next: Holding[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const held = new Set(list.map((h) => h.code));
  const unfilled = list.filter((h) => h.shares === null).length;
  const nameOf = (code: string) => quotes[code]?.name ?? code;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const remove = (code: string, zero = false) => {
    const name = nameOf(code);
    if (window.confirm(fill(zero ? text.track_manage_zero_confirm : text.track_manual_delete_confirm, { name })))
      onChange(removeCode(list, code));
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-12 w-full rounded-full bg-ink/[0.06] px-3 text-sm font-medium text-brand hover:bg-ink/10 dark:bg-white/10"
      >
        {text.track_manage_open}
        {unfilled > 0 && (
          <span className="ml-1.5 text-xs font-normal text-muted">
            {fill(text.track_manage_unfilled_count, { count: unfilled })}
          </span>
        )}
      </button>
      {open &&
        createPortal(
          <div className="view-dim fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setOpen(false)}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="holdings-manage-title"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85vh] w-full max-w-md sheet-in overflow-y-auto rounded-t-3xl bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:rounded-3xl"
            >
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 id="holdings-manage-title" className="font-semibold text-ink">
                  {text.track_manage_title}
                </h3>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-full bg-navy px-4 py-1.5 text-sm font-medium text-white"
                >
                  {text.track_manage_done}
                </button>
              </div>
              <p className="text-xs leading-relaxed text-muted">{text.track_manage_note}</p>
              {list.length === 0 ? (
                <p className="py-4 text-sm text-muted">{text.track_manage_empty}</p>
              ) : (
                <ul className="divide-y divide-rule">
                  {list.map((h) => (
                    <ShareRow
                      key={h.code}
                      h={h}
                      name={nameOf(h.code)}
                      text={text}
                      onSet={(n) => onChange(setShares(list, h.code, n))}
                      onTotal={(v) => onChange(setTotal(list, h.code, v))}
                      onDelete={(zero) => remove(h.code, zero)}
                    />
                  ))}
                </ul>
              )}
              <div className="mt-3">
                <AddRow quotes={quotes} held={held} text={text} onAdd={(h) => onChange(upsertHolding(list, h))} />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
