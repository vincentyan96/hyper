import FlagGate from "@/components/FlagGate";
import type { Metadata } from "next";
import Link from "next/link";

import { getCopy, getEtfs, t } from "@/lib/data";
import { GLASS } from "@/lib/glass";
import { formatPercent } from "@/lib/format";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "etfs_title") };

// name over code + payout frequency | trailing yield | 1-year total return
const ROW_GRID = "grid grid-cols-[1fr_3.5rem_4.5rem] items-center gap-x-3";

function signed(v: number | null) {
  return v === null ? "—" : `${v > 0 ? "+" : ""}${formatPercent(v)}`;
}

export default function EtfsPage() {
  const etfs = getEtfs();
  const frequency = copy.ui.etf_frequency as Record<string, string>;
  return (
    <FlagGate flag="etf" closed={t(copy, "etf_closed")}>
    <div className="wide-page space-y-5 sm:space-y-6">
      <header className="page-hero">
        <h1 className="text-[28px] font-semibold leading-tight text-ink">{t(copy, "etfs_title")}</h1>
        <p className="text-xs text-muted">{t(copy, "etfs_hint", { count: etfs.length })}</p>
      </header>
      <div className={`${GLASS} px-4`}>
        <div aria-hidden="true" className={`${ROW_GRID} border-b border-rule py-2 text-xs text-muted`}>
          <span>{t(copy, "table_name")}</span>
          <span className="text-right">{t(copy, "etf_table_yield")}</span>
          <span className="text-right">{t(copy, "etf_table_return")}</span>
        </div>
        <ul>
          {etfs.map((e) => (
            <li key={e.code} className="border-b border-rule last:border-b-0">
              <Link href={`/etf/${e.code}/`} className={`${ROW_GRID} group min-h-14 py-2 focus-visible:outline-none`}>
                <span className="min-w-0">
                  <span className="block truncate font-medium text-ink group-hover:text-accent">{e.name}</span>
                  <span className="block truncate text-xs tabular-nums text-muted">
                    {e.code} · {frequency[e.frequency]}
                  </span>
                </span>
                <span className="text-right text-sm tabular-nums text-ink-soft">{formatPercent(e.trailing_yield)}</span>
                <span className="text-right text-sm tabular-nums text-ink-soft">{signed(e.one_year)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        {t(copy, "etf_table_note")}
        {t(copy, "etf_return_note")}
      </p>
      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </div>
    </FlagGate>
  );
}
