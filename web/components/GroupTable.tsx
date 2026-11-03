"use client";

import Link from "next/link";
import { useState } from "react";

import { formatOneDecimal, formatPercent } from "@/lib/format";
import { type GroupRow, type SortKey, sortRows } from "@/lib/industry/groups";

export interface GroupTableText {
  name: string;
  eps: string;
  pe: string;
  gm: string;
  show_all?: string;
  show_less?: string;
}

const COLUMNS: SortKey[] = ["eps", "pe", "gross_margin"];

function eps(v: number | null) {
  return v === null ? "—" : v.toLocaleString("zh-TW", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// EPS, P/E and gross margin of a group's members, in market-value order; a column header sorts
// by that column (high to low, then low to high, then back). With `limit`, the first rows show
// and a button lists the rest. `self` is highlighted and not linked.
export default function GroupTable({
  rows,
  text,
  self,
  limit,
}: {
  rows: GroupRow[];
  text: GroupTableText;
  self?: string;
  limit?: number;
}) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);
  const [all, setAll] = useState(false);
  const sorted = sort ? sortRows(rows, sort.key, sort.desc) : rows;
  const shown = limit && !all ? sorted.slice(0, limit) : sorted;
  const label = { eps: text.eps, pe: text.pe, gross_margin: text.gm };
  const cycle = (key: SortKey) =>
    setSort((s) => (s?.key !== key ? { key, desc: true } : s.desc ? { key, desc: false } : null));
  return (
    <div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-rule text-xs text-muted">
            <th scope="col" className="py-2.5 text-left font-normal">{text.name}</th>
            {COLUMNS.map((k) => (
              <th
                key={k}
                scope="col"
                aria-sort={sort?.key === k ? (sort.desc ? "descending" : "ascending") : "none"}
                className="py-1 text-right font-normal"
              >
                <button
                  type="button"
                  onClick={() => cycle(k)}
                  className={`inline-flex items-center gap-0.5 rounded-md px-1 py-1.5 ${sort?.key === k ? "font-semibold text-brand" : "hover:text-ink"}`}
                >
                  {label[k]}
                  <span aria-hidden="true" className="w-2 text-[9px]">
                    {sort?.key === k ? (sort.desc ? "▼" : "▲") : ""}
                  </span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.code} className={`border-b border-rule last:border-b-0 ${r.code === self ? "bg-brand/5" : ""}`}>
              <th scope="row" className="py-3 pr-2 text-left font-normal">
                {r.code === self ? (
                  <span className="font-semibold text-ink">{r.name}</span>
                ) : (
                  <Link href={`/stock/${r.code}/`} className="font-medium text-ink hover:text-brand">
                    {r.name}
                  </Link>
                )}
                <span className="block text-[11px] tabular-nums text-muted">{r.code}</span>
              </th>
              <td className={`py-3 text-right tabular-nums ${r.eps !== null && r.eps < 0 ? "text-muted" : "text-ink"}`}>
                {eps(r.eps)}
              </td>
              <td className="py-3 text-right tabular-nums text-ink">{r.pe ? formatOneDecimal(r.pe) : "—"}</td>
              <td className="py-3 text-right tabular-nums text-ink">
                {r.gross_margin !== null ? formatPercent(r.gross_margin) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {limit && rows.length > limit && text.show_all && (
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          className="mt-2 w-full rounded-xl bg-paper py-2.5 text-sm font-medium text-brand hover:bg-brand/10"
        >
          {all ? text.show_less : text.show_all.replace("{count}", rows.length.toLocaleString("zh-TW"))}
        </button>
      )}
    </div>
  );
}
