"use client";

import Link from "next/link";
import { Check, Plus, X } from "lucide-react";
import { useEffect, useId, useState } from "react";

import GlassCard from "@/components/GlassCard";
import PhotoImport from "@/components/PhotoImport";

import {
  type Holding,
  type KnownSecurity,
  addCode,
  mergeHoldings,
  setCost,
  setShares,
} from "@/lib/portfolio/holdings";
import {
  loadHoldings,
  onHoldingsChange,
  saveHoldings,
} from "@/lib/portfolio/store";

const MAX_HITS = 6;

export type Security = KnownSecurity & { href: string | null };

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

export default function HoldingsImport({
  securities,
  text,
}: {
  securities: Security[];
  text: Record<string, string>;
}) {
  const [list, setList] = useState<Holding[] | null>(null);
  const byCode = new Map(securities.map((s) => [s.code, s]));

  const [query, setQuery] = useState("");
  const searchId = useId();

  useEffect(() => {
    const sync = () => setList(loadHoldings());
    sync();
    return onHoldingsChange(sync);
  }, []);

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
                    {s?.href ? (
                      <Link
                        href={s.href}
                        className="font-medium text-ink hover:text-brand"
                      >
                        <span className="mr-1.5 text-sm tabular-nums text-muted">
                          {h.code}
                        </span>
                        {s.name}
                      </Link>
                    ) : s ? (
                      <span className="font-medium text-ink">
                        <span className="mr-1.5 text-sm tabular-nums text-muted">
                          {h.code}
                        </span>
                        {s.name}
                      </span>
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
        <PhotoImport
          securities={securities}
          text={text}
          onConfirm={(incoming) => list && update(mergeHoldings(list, incoming))}
        />
      </GlassCard>
    </div>
  );
}
