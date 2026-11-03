import type { Metadata } from "next";
import Link from "next/link";

import GroupTable from "@/components/GroupTable";
import { getCopy, getGroups, t } from "@/lib/data";
import { formatOneDecimal } from "@/lib/format";
import { GLASS } from "@/lib/glass";
import { groupRows } from "@/lib/industry/groups";

const copy = getCopy();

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

export default async function IndustryPage({ params }: Params) {
  const doc = getGroups();
  const g = group((await params).key);
  const basis = doc.basis.filter((b) => b.group === g.key);
  return (
    <div className="space-y-6">
      <header className="page-hero space-y-1.5">
        <p className="text-xs text-muted">
          <Link href="/market/#industry-map" className="hover:text-brand">
            ← {t(copy, "group_back")}
          </Link>
          <span className="ml-2">{t(copy, `group_kind_${g.kind}`)}</span>
        </p>
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">{g.name}</h1>
        {g.note && <p className="text-sm text-ink-soft">{g.note}</p>}
        <p className="text-sm text-muted">
          {g.avg_pe !== null ? t(copy, "group_avg_pe", { pe: formatOneDecimal(g.avg_pe) }) : t(copy, "group_no_pe")}
          {"・"}
          {t(copy, "group_sample", { used: g.pe_count, total: g.count })}
        </p>
      </header>
      <div className={`${GLASS} px-4 py-2`}>
        <GroupTable
          rows={groupRows(doc, g)}
          text={{ name: t(copy, "table_name"), eps: t(copy, "group_col_eps"), pe: t(copy, "group_col_pe"), gm: t(copy, "group_col_gm") }}
        />
      </div>
      {basis.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-ink">{t(copy, "group_basis_title")}</h2>
          <ul className="space-y-1 text-xs leading-relaxed text-ink-soft">
            {basis.map((b) => (
              <li key={b.code}>
                {doc.stocks[b.code].name}：{b.basis}
                {b.source ? (
                  <a href={b.source} target="_blank" rel="noopener noreferrer" className="ml-1 text-brand hover:underline">
                    ↗
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-xs leading-relaxed text-muted">{t(copy, "group_page_note", { date: doc.as_of ?? "—" })}</p>
      <p className="text-xs leading-relaxed text-muted">{t(copy, "group_map_note")}</p>
    </div>
  );
}
