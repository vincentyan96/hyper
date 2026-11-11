"use client";

import Link from "next/link";
import { Check, Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import GlassCard from "@/components/GlassCard";

import {
  type Holding,
  type ImportRow,
  type KnownSecurity,
  type RecognizedItem,
  addCode,
  mergeHoldings,
  setCost,
  setShares,
  toRows,
  validCost,
} from "@/lib/portfolio/holdings";
import {
  loadHoldings,
  onHoldingsChange,
  saveHoldings,
} from "@/lib/portfolio/store";

// Claude reads images up to about this long side; larger ones only cost upload time.
const MAX_SIDE = 1568;
const MAX_HITS = 6;

export type Security = KnownSecurity & { href: string };

/** Downscale on the phone before upload; returns base64 JPEG without the data: prefix. */
async function prepare(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

/** Share count or average cost in the list: type to fill in or change; saved when leaving the field or on Enter. */
function SharesInput({
  shares,
  label,
  placeholder,
  unit,
  decimal = false,
  onSave,
}: {
  shares: number | null;
  label: string;
  placeholder: string;
  unit: string;
  /** average cost: allow decimals */
  decimal?: boolean;
  onSave: (v: number | null) => void;
}) {
  const [value, setValue] = useState(shares === null ? "" : String(shares));
  const commit = () => {
    const raw = Number(value.replace(decimal ? /[^\d.]/g : /[^\d]/g, ""));
    const n = decimal ? raw : Math.round(raw);
    const next = n > 0 ? n : null;
    if (next !== shares) onSave(next);
  };
  return (
    <span className="flex items-center gap-1">
      <input
        aria-label={label}
        inputMode={decimal ? "decimal" : "numeric"}
        value={value}
        placeholder={placeholder}
        onChange={(e) =>
          setValue(e.target.value.replace(decimal ? /[^\d.,]/g : /[^\d,]/g, ""))
        }
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className="w-24 rounded-lg border border-rule bg-surface px-2 py-1 text-right text-sm tabular-nums text-ink placeholder:text-muted"
      />
      <span className="text-xs text-muted">{unit}</span>
    </span>
  );
}

type Phase =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "review"; rows: ImportRow[] }
  | { kind: "error"; message: string };

export default function HoldingsImport({
  securities,
  text,
}: {
  securities: Security[];
  text: Record<string, string>;
}) {
  const [list, setList] = useState<Holding[] | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const inputId = useId();
  const reviewRef = useRef<HTMLElement>(null);
  const byCode = new Map(securities.map((s) => [s.code, s]));

  const [query, setQuery] = useState("");
  const searchId = useId();

  useEffect(() => {
    const sync = () => setList(loadHoldings());
    sync();
    return onHoldingsChange(sync);
  }, []);

  // bring the results into view on a phone, where they appear below the fold
  const reviewing = phase.kind === "review";
  useEffect(() => {
    if (reviewing)
      reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [reviewing]);

  const lower = query.trim().toLowerCase();
  const hits = lower
    ? securities
        .filter(
          (s) =>
            s.code.toLowerCase().startsWith(lower) ||
            s.name.toLowerCase().includes(lower),
        )
        .slice(0, MAX_HITS)
    : [];

  const update = (next: Holding[]) => {
    setList(next);
    saveHoldings(next);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setPhase({ kind: "reading" });
    try {
      const image = await prepare(file);
      const res = await fetch("/api/recognize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ image, media_type: "image/jpeg" }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        holdings?: RecognizedItem[];
        not_holdings?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setPhase({
          kind: "error",
          message: text[`pf_error_${body.error}`] ?? text.pf_error_upstream,
        });
        return;
      }
      const rows = toRows(body.holdings ?? [], securities);
      if (rows.length === 0) {
        setPhase({
          kind: "error",
          message: body.not_holdings
            ? text.pf_not_holdings
            : text.pf_none_found,
        });
        return;
      }
      setPhase({ kind: "review", rows });
    } catch {
      setPhase({ kind: "error", message: text.pf_error_network });
    }
  };

  const setRow = (i: number, patch: Partial<ImportRow>) => {
    if (phase.kind !== "review") return;
    const rows = phase.rows.map((r, j) => {
      if (j !== i) return r;
      const next = { ...r, ...patch };
      if (patch.code !== undefined) {
        const s = next.code ? byCode.get(next.code) : undefined;
        next.covered = Boolean(s);
        if (s) next.name = s.name;
      }
      return next;
    });
    setPhase({ kind: "review", rows });
  };

  const confirm = () => {
    if (phase.kind !== "review" || !list) return;
    const incoming = phase.rows
      .filter((r) => r.code && r.shares > 0)
      .map((r) => ({
        code: r.code as string,
        shares: r.shares,
        ...(r.cost !== null && { cost: r.cost }),
      }));
    update(mergeHoldings(list, incoming));
    setPhase({ kind: "idle" });
  };

  const input =
    "w-full rounded-lg border border-rule bg-surface px-2 py-1.5 text-sm tabular-nums text-ink";

  return (
    <div className="space-y-6">
      <GlassCard aria-labelledby="pf-add" className="space-y-3">
        <h2 id="pf-add" className="text-base font-semibold text-ink">
          {text.pf_add_title}
        </h2>
        <label htmlFor={searchId} className="sr-only">
          {text.pf_add_title}
        </label>
        <input
          id={searchId}
          type="search"
          autoComplete="off"
          value={query}
          placeholder={text.pf_add_placeholder}
          onChange={(e) => setQuery(e.target.value)}
          className="h-11 w-full rounded-xl border border-rule bg-surface px-3 text-base text-ink placeholder:text-muted"
        />
        {query.trim() && (
          <ul className="divide-y divide-rule">
            {hits.length === 0 ? (
              <li className="py-2.5 text-sm text-muted">{text.pf_add_none}</li>
            ) : (
              hits.map((s) => {
                const held = list?.some((h) => h.code === s.code);
                return (
                  <li key={s.code} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1 text-ink">
                      <span className="mr-1.5 text-sm tabular-nums text-muted">
                        {s.code}
                      </span>
                      {s.name}
                    </span>
                    <button
                      type="button"
                      disabled={held || !list}
                      onClick={() => list && update(addCode(list, s.code))}
                      className="rounded-full bg-navy px-3 py-1 text-sm text-white disabled:bg-paper disabled:text-muted"
                    >
                      {held ? (
                        <>
                          <Check size={14} aria-hidden="true" className="inline-block align-[-0.15em]" /> {text.pf_added}
                        </>
                      ) : (
                        <>
                          <Plus size={14} aria-hidden="true" className="inline-block align-[-0.15em]" /> {text.pf_add}
                        </>
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        )}
      </GlassCard>

      <GlassCard aria-labelledby="pf-list" className="space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="pf-list" className="text-base font-semibold text-ink">
            {text.pf_list_title}
          </h2>
          {list && list.length > 0 && (
            <button
              type="button"
              className="text-xs text-muted hover:text-ink"
              onClick={() => {
                if (window.confirm(text.pf_clear_confirm)) update([]);
              }}
            >
              {text.pf_clear}
            </button>
          )}
        </div>
        {list === null ? null : list.length === 0 ? (
          <p className="text-sm text-ink-soft">{text.pf_empty}</p>
        ) : (
          <ul className="divide-y divide-rule">
            {list.map((h) => {
              const s = byCode.get(h.code);
              return (
                <li key={h.code} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <span className="min-w-0 flex-1 basis-40">
                    {s ? (
                      <Link
                        href={s.href}
                        className="font-medium text-ink hover:text-brand"
                      >
                        <span className="mr-1.5 text-sm tabular-nums text-muted">
                          {h.code}
                        </span>
                        {s.name}
                      </Link>
                    ) : (
                      <span className="text-ink">
                        <span className="mr-1.5 text-sm tabular-nums text-muted">
                          {h.code}
                        </span>
                        <span className="text-xs text-muted">
                          {text.pf_not_covered}
                        </span>
                      </span>
                    )}
                  </span>
                  <SharesInput
                    key={`${h.code}-${h.shares}`}
                    shares={h.shares}
                    label={`${text.pf_shares}：${s?.name ?? h.code}`}
                    placeholder={text.pf_no_shares}
                    unit={text.pf_shares_unit}
                    onSave={(v) => update(setShares(list, h.code, v))}
                  />
                  <SharesInput
                    key={`${h.code}-cost-${h.cost ?? ""}`}
                    shares={h.cost ?? null}
                    decimal
                    label={`${text.pf_cost}：${s?.name ?? h.code}`}
                    placeholder={text.pf_cost_placeholder}
                    unit={text.pf_cost_unit}
                    onSave={(v) => update(setCost(list, h.code, v))}
                  />
                  <button
                    type="button"
                    aria-label={`${text.pf_remove}：${s?.name ?? h.code}`}
                    className="px-1.5 text-muted hover:text-ink"
                    onClick={() =>
                      update(list.filter((x) => x.code !== h.code))
                    }
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </GlassCard>

      <GlassCard aria-labelledby="pf-import" className="space-y-4">
        <h2 id="pf-import" className="text-base font-semibold text-ink">
          {text.pf_import_title}
        </h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-soft">
          <li>{text.pf_step_1}</li>
          <li>{text.pf_step_2}</li>
          <li>{text.pf_step_3}</li>
        </ol>
        <label
          htmlFor={inputId}
          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-base font-medium text-white ${phase.kind === "reading" ? "pointer-events-none bg-navy/60" : "bg-navy hover:bg-navy/90"}`}
        >
          {phase.kind === "reading" ? text.pf_reading : text.pf_upload}
        </label>
        <input
          id={inputId}
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={phase.kind === "reading"}
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <p className="text-xs leading-relaxed text-muted">{text.pf_privacy}</p>
        {phase.kind === "error" && (
          <p
            role="alert"
            className="rounded-lg bg-paper px-3 py-2 text-sm text-ink-soft"
          >
            {phase.message}
          </p>
        )}
      </GlassCard>

      {phase.kind === "review" && (
        <GlassCard
          ref={reviewRef}
          aria-labelledby="pf-review"
          className="space-y-4"
        >
          <h2 id="pf-review" className="text-base font-semibold text-ink">
            {text.pf_review_title}
          </h2>
          <p className="text-sm text-ink-soft">{text.pf_review_hint}</p>
          <ul className="divide-y divide-rule">
            {phase.rows.map((r, i) => (
              <li
                key={i}
                className="grid grid-cols-[4.5rem_1fr_5rem_5rem_auto] items-center gap-2 py-2.5"
              >
                <input
                  aria-label={text.pf_code}
                  className={input}
                  value={r.code ?? ""}
                  placeholder={text.pf_code}
                  onChange={(e) =>
                    setRow(i, {
                      code: e.target.value.trim().toUpperCase() || null,
                    })
                  }
                />
                <span className="min-w-0 text-sm text-ink">
                  <span className="block truncate">{r.name}</span>
                  {!r.code ? (
                    <span className="block text-xs text-muted">
                      {text.pf_need_code}
                    </span>
                  ) : (
                    !r.covered && (
                      <span className="block text-xs text-muted">
                        {text.pf_not_covered}
                      </span>
                    )
                  )}
                </span>
                <input
                  aria-label={text.pf_shares}
                  className={`${input} text-right`}
                  inputMode="numeric"
                  value={r.shares}
                  onChange={(e) =>
                    setRow(i, {
                      shares: Math.max(
                        0,
                        Math.round(
                          Number(e.target.value.replace(/\D/g, "")) || 0,
                        ),
                      ),
                    })
                  }
                />
                <input
                  aria-label={text.pf_cost}
                  className={`${input} text-right`}
                  inputMode="decimal"
                  placeholder={text.pf_cost_placeholder}
                  defaultValue={r.cost ?? ""}
                  onBlur={(e) =>
                    setRow(i, {
                      cost:
                        validCost(Number(e.target.value.replace(/[^\d.]/g, ""))) ??
                        null,
                    })
                  }
                />
                <button
                  type="button"
                  aria-label={`${text.pf_remove}：${r.name}`}
                  className="px-1.5 text-muted hover:text-ink"
                  onClick={() =>
                    setPhase({
                      kind: "review",
                      rows: phase.rows.filter((_, j) => j !== i),
                    })
                  }
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {phase.rows.some((r) => !r.code) && (
            <p className="text-xs text-muted">
              {text.pf_skip_no_code.replace(
                "{count}",
                String(phase.rows.filter((r) => !r.code).length),
              )}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              className="rounded-lg border border-rule px-4 py-2 text-sm text-ink-soft"
              onClick={() => setPhase({ kind: "idle" })}
            >
              {text.pf_cancel}
            </button>
            <button
              type="button"
              className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white"
              onClick={confirm}
            >
              {text.pf_confirm}
            </button>
          </div>
        </GlassCard>
      )}
    </div>
  );
}
