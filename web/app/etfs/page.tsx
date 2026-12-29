import FlagGate from "@/components/FlagGate";
import type { Metadata } from "next";
import Link from "next/link";

import { getCopy, getEtfs, t } from "@/lib/data";
import { GLASS } from "@/lib/glass";
import { formatPercent } from "@/lib/format";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "etfs_title") };

// code | name + index | trailing yield | 1-year total return
const ROW_GRID = "grid grid-cols-[3.75rem_1fr_3.25rem_4.25rem] items-start gap-x-3";

function signed(v: number | null) {
  return v === null ? "—" : `${v > 0 ? "+" : ""}${formatPercent(v)}`;
}

export default function EtfsPage() {
  const etfs = getEtfs();
  const frequency = copy.ui.etf_frequency as Record<string, string>;
  return (
    <FlagGate flag="etf" closed={t(copy, "etf_closed")}>
    <div className="space-y-3 sm:space-y-4">
      <header className="page-hero space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{t(copy, "etfs_title")}</h1>
        <p className="text-sm text-muted">{t(copy, "etfs_hint", { count: etfs.length })}</p>
      </header>
      <div className={`${GLASS} px-4`}>
        <div aria-hidden="true" className={`${ROW_GRID} border-b border-rule py-2.5 text-xs text-muted`}>
          <span>{t(copy, "table_code")}</span>
          <span>{t(copy, "table_name")}</span>
          <span className="text-right">{t(copy, "etf_table_yield")}</span>
          <span className="text-right">{t(copy, "etf_table_return")}</span>
        </div>
        <ul>
          {etfs.map((e) => (
            <li key={e.code} className="border-b border-rule last:border-b-0">
              <Link href={`/etf/${e.code}/`} className={`${ROW_GRID} group py-3 focus-visible:outline-none`}>
                <span className="text-sm tabular-nums text-muted">{e.code}</span>
                <span className="min-w-0">
                  <span className="block font-medium text-ink group-hover:text-accent">{e.name}</span>
                  <span className="block truncate text-xs text-muted">{frequency[e.frequency]}</span>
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
