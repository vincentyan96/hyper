import type { Metadata } from "next";
import Link from "next/link";

import GroupRanking from "@/components/GroupRanking";
import { getCopy, getGroups, t } from "@/lib/data";
import { formatOneDecimal } from "@/lib/format";
import { GLASS } from "@/lib/glass";
import { metricRows, rankGroup } from "@/lib/industry/groups";

const copy = getCopy();

// rows shown before "show all"
const FIRST_ROWS = 10;

export const dynamicParams = false;

export function generateStaticParams() {
  return getGroups().groups.map((g) => ({ key: g.key }));
}

type Params = { params: Promise<{ key: string }> };

function group(key: string) {
  return getGroups().groups.find((g) => g.key === key)!;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return { title: group((await params).key).name };
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="px-2 text-center">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-ink">
        {value}
        <span className="ml-0.5 text-xs font-normal text-muted">{unit}</span>
      </p>
    </div>
  );
}

export default async function IndustryPage({ params }: Params) {
  const doc = getGroups();
  const g = group((await params).key);
  const basis = doc.basis.filter((b) => b.group === g.key);
  const times = t(copy, "group_unit_times");
  const stocks = t(copy, "group_unit_stocks");
  return (
    <div className="space-y-5">
      <header className="page-hero space-y-2">
        {/* the hash opens 看分析 › 產業 › 產業地圖 on the market page */}
        <Link href="/market/#industry-map" className="text-xs text-muted hover:text-brand">
          ← {t(copy, "group_back")}
        </Link>
        <div className="flex items-center gap-2">
          <h1 className="text-[28px] font-semibold tracking-tight text-ink">{g.name}</h1>
          <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand">
            {t(copy, `group_kind_${g.kind}`)}
          </span>
        </div>
        {g.note && <p className="text-sm text-ink-soft">{g.note}</p>}
      </header>
      <div className={`${GLASS} grid grid-cols-3 divide-x divide-rule py-4`}>
        <Stat label={t(copy, "group_stat_pe")} value={g.avg_pe !== null ? formatOneDecimal(g.avg_pe) : "—"} unit={g.avg_pe !== null ? times : ""} />
        <Stat label={t(copy, "group_stat_used")} value={String(g.pe_count)} unit={stocks} />
        <Stat label={t(copy, "group_stat_count")} value={String(g.count)} unit={stocks} />
      </div>
      <div className={`${GLASS} p-4`}>
        <GroupRanking
          rows={rankGroup(metricRows(doc, g))}
          limit={FIRST_ROWS}
          text={{
            podium: t(copy, "rank_podium"),
            total: t(copy, "rank_total"),
            om: t(copy, "rank_col_om"),
            revenue: t(copy, "rank_col_revenue"),
            profit: t(copy, "rank_col_profit"),
            yoy: t(copy, "rank_yoy"),
            qoq: t(copy, "rank_qoq"),
            fpe: t(copy, "rank_col_fpe"),
            fcf: t(copy, "rank_col_fcf"),
            roe: t(copy, "rank_col_roe"),
            times,
            yi: t(copy, "rank_unit_yi"),
            show_all: t(copy, "group_show_all_rows"),
            show_less: t(copy, "group_show_less"),
          }}
        />
      </div>
      <details className={`${GLASS} group px-4 py-3`}>
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-ink-soft [&::-webkit-details-marker]:hidden">
          {t(copy, "group_about")}
          <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="mt-3 space-y-3 text-xs leading-relaxed text-muted">
          <p>{t(copy, "rank_page_note", { date: doc.as_of ?? "—" })}</p>
          <p>{t(copy, "rank_method_note")}</p>
          <p>{t(copy, "group_map_note")}</p>
          {basis.length > 0 && (
            <div className="space-y-1">
              <p className="font-medium text-ink-soft">{t(copy, "group_basis_title")}</p>
              <ul className="space-y-1">
                {basis.map((b) => (
                  <li key={b.code}>
                    {doc.stocks[b.code].name}：{b.basis}
                    {b.source && (
                      <a href={b.source} target="_blank" rel="noopener noreferrer" className="ml-1 text-brand hover:underline">
                        ↗
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </details>
      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </div>
  );
}
