import Link from "next/link";

import { formatOneDecimal, formatPercent } from "@/lib/format";
import type { GroupRow } from "@/lib/industry/groups";

export interface GroupTableText {
  name: string;
  eps: string;
  pe: string;
  gm: string;
}

// EPS, P/E and gross margin of a group's members; every name links to its stock page
// (full analysis or the basic-figures page). `self` is highlighted and not linked.
export default function GroupTable({ rows, text, self }: { rows: GroupRow[]; text: GroupTableText; self?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-rule text-xs text-muted">
            <th scope="col" className="py-2 text-left font-normal">{text.name}</th>
            <th scope="col" className="py-2 text-right font-normal">{text.eps}</th>
            <th scope="col" className="py-2 text-right font-normal">{text.pe}</th>
            <th scope="col" className="py-2 text-right font-normal">{text.gm}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code} className={`border-b border-rule last:border-b-0 ${r.code === self ? "bg-stock/5" : ""}`}>
              <th scope="row" className="py-2 text-left font-normal">
                {r.code === self ? (
                  <span className="font-semibold text-ink">{r.name}</span>
                ) : (
                  <Link href={`/stock/${r.code}/`} className="text-ink hover:text-brand">
                    {r.name}
                  </Link>
                )}
                <span className="ml-1.5 text-xs tabular-nums text-muted">{r.code}</span>
              </th>
              <td className="py-2 text-right tabular-nums text-ink-soft">
                {r.eps !== null ? r.eps.toLocaleString("zh-TW", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}
              </td>
              <td className="py-2 text-right tabular-nums text-ink-soft">{r.pe ? formatOneDecimal(r.pe) : "—"}</td>
              <td className="py-2 text-right tabular-nums text-ink-soft">
                {r.gross_margin !== null ? formatPercent(r.gross_margin) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
