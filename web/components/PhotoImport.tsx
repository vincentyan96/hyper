"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import Footnote from "@/components/Footnote";

import {
  type Holding,
  type ImportRow,
  type KnownSecurity,
  type RecognizedItem,
  toRows,
  validCost,
} from "@/lib/portfolio/holdings";

// Claude reads images up to about this long side; larger ones only cost upload time.
const MAX_SIDE = 1568;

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

type Phase =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "review"; rows: ImportRow[] }
  | { kind: "error"; message: string };

/** Broker screenshot -> recognized holdings -> user checks the rows -> onConfirm. Used on the
 * 我的持股 page and the home 拍照上傳 card; both save into the same list. */
export default function PhotoImport({
  securities,
  text,
  onConfirm,
}: {
  securities: readonly KnownSecurity[];
  text: Record<string, string>;
  onConfirm: (incoming: Holding[]) => void;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const inputId = useId();
  const reviewRef = useRef<HTMLDivElement>(null);
  const byCode = new Map(securities.map((s) => [s.code, s]));

  // bring the results into view on a phone, where they appear below the fold
  const reviewing = phase.kind === "review";
  useEffect(() => {
    if (reviewing)
      reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [reviewing]);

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
    if (phase.kind !== "review") return;
    onConfirm(
      phase.rows
        .filter((r) => r.code && r.shares > 0)
        .map((r) => ({
          code: r.code as string,
          shares: r.shares,
          ...(r.cost !== null && { cost: r.cost }),
        })),
    );
    setPhase({ kind: "idle" });
  };

  const input =
    "w-full min-w-0 rounded-lg border border-rule bg-surface px-2 py-1.5 text-base tabular-nums text-ink";

  return (
    <div className="space-y-4">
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
      <Footnote label={text.pf_privacy_label}>
        <p>{text.pf_privacy}</p>
      </Footnote>
      {phase.kind === "error" && (
        <p
          role="alert"
          className="rounded-lg bg-paper px-3 py-2 text-sm text-ink-soft"
        >
          {phase.message}
        </p>
      )}

      {phase.kind === "review" && (
        <div
          ref={reviewRef}
          role="group"
          aria-labelledby={`${inputId}-review`}
          className="space-y-4 rounded-xl bg-paper p-3"
        >
          <p id={`${inputId}-review`} className="font-semibold text-ink">
            {text.pf_review_title}
          </p>
          <p className="text-sm text-ink-soft">{text.pf_review_hint}</p>
          <ul className="divide-y divide-rule">
            {phase.rows.map((r, i) => (
              <li
                key={i}
                className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-2 py-2.5 sm:grid-cols-[4.5rem_minmax(0,1fr)_6rem_6rem_auto]"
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
                {/* phones: shares and cost on a second line; wider screens: one row */}
                <div className="order-last col-span-3 grid grid-cols-2 gap-2 sm:order-none sm:contents">
                  <input
                    aria-label={text.pf_shares}
                    placeholder={text.pf_shares}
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
                          validCost(
                            Number(e.target.value.replace(/[^\d.]/g, "")),
                          ) ?? null,
                      })
                    }
                  />
                </div>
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
              className="rounded-lg border border-rule bg-surface px-4 py-2 text-sm text-ink-soft"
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
        </div>
      )}
    </div>
  );
}
