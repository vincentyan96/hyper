import Link from "next/link";

import Change from "@/components/Change";
import { formatPercent, formatPrice } from "@/lib/format";

export interface TrackStock {
  code: string;
  name: string;
  close: number | null;
  change_pct: number | null;
}

export interface TrackIndustry {
  name: string;
  stocks: TrackStock[];
}

// 產業追蹤: every stock the site fully covers, grouped by official industry (in official code order),
// each industry folded to one line until opened. Only the day's close and move are shown.
export default function IndustryTrack({
  industries,
  unit,
}: {
  industries: TrackIndustry[];
  /** "{n} 檔" */
  unit: string;
}) {
  return (
    <ul className="divide-y divide-rule">
      {industries.map((ind) => (
        <li key={ind.name}>
          <details className="group py-1">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
              <span className="text-[15px] font-semibold text-ink">{ind.name}</span>
              <span className="flex items-center gap-2 text-xs tabular-nums text-muted">
                {unit.replace("{n}", String(ind.stocks.length))}
                <span aria-hidden="true" className="transition-transform group-open:rotate-180">
                  ⌄
                </span>
              </span>
            </summary>
            <ul className="grid grid-cols-1 gap-1.5 pb-3 sm:grid-cols-2">
              {ind.stocks.map((s) => (
                <li key={s.code}>
                  <Link
                    href={`/stock/${s.code}/`}
                    className="flex items-center justify-between gap-3 rounded-xl bg-paper px-3 py-2 transition-colors hover:ring-1 hover:ring-brand"
                  >
                    <span className="min-w-0 truncate text-sm text-ink">
                      {s.name}
                      <span className="ml-1.5 text-xs tabular-nums text-muted">{s.code}</span>
                    </span>
                    <span className="flex shrink-0 items-baseline gap-2 text-sm tabular-nums">
                      {s.close !== null && <span className="text-ink">{formatPrice(s.close)}</span>}
                      {s.change_pct !== null && (
                        <Change value={s.change_pct} text={formatPercent(Math.abs(s.change_pct))} />
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ul>
  );
}
