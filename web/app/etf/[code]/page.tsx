import type { Metadata } from "next";
import Link from "next/link";

import DcaCalculator from "@/components/DcaCalculator";
import DividendSection from "@/components/DividendSection";
import IndexChart from "@/components/IndexChartLazy";
import { getCopy, getEtf, getEtfs, t, uiStrings } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";
import type { Copy, EtfDoc } from "@/lib/types";

export const dynamicParams = false;

export function generateStaticParams() {
  return getEtfs().map((e) => ({ code: e.code }));
}

type Params = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { code } = await params;
  const etf = getEtf(code);
  return { title: `${etf.name} ${etf.code}` };
}

function signed(v: number | null) {
  return v === null ? "—" : `${v > 0 ? "+" : ""}${formatPercent(v)}`;
}

function SectionTitle({ id, title, aside }: { id: string; title: string; aside?: string }) {
  return (
    <div className="section-title flex items-baseline justify-between gap-3 border-b border-rule pb-3">
      <h2 id={id} className="text-base font-semibold text-ink">
        {title}
      </h2>
      {aside && <span className="text-xs tabular-nums text-muted">{aside}</span>}
    </div>
  );
}

export default async function EtfPage({ params }: Params) {
  const { code } = await params;
  const etf = getEtf(code);
  const copy = getCopy();
  const frequency = copy.ui.etf_frequency as Record<string, string>;
  const indexName = etf.index && etf.index !== "不適用" ? etf.index : t(copy, "etf_index_active");

  return (
    <article className="space-y-5 sm:space-y-6">
      <header>
        <nav aria-label="breadcrumb" className="mb-4 text-sm text-muted">
          <Link href="/etfs/" className="hover:text-ink">
            {t(copy, "nav_etfs")}
          </Link>
          <span aria-hidden="true" className="mx-2">
            /
          </span>
          <span className="text-ink-soft">{etf.name}</span>
        </nav>
        <p className="text-sm tabular-nums text-muted">{etf.code}</p>
        <h1 className="mt-1 text-[34px] font-semibold leading-tight tracking-tight text-ink">{etf.name}</h1>
        <dl className="mt-3 flex gap-2 text-sm text-ink-soft">
          <dt className="shrink-0 text-muted">{t(copy, "etf_index")}</dt>
          <dd>{indexName}</dd>
        </dl>
        {etf.saving_rank && etf.saving_accounts && (
          <p className="mt-1 text-sm text-muted">{t(copy, "etf_saving_rank", { rank: etf.saving_rank, accounts: formatNumber(etf.saving_accounts, 0) })}</p>
        )}
      </header>

      <ReturnSection etf={etf} copy={copy} />

      <section aria-labelledby="dividends" className="space-y-4">
        <SectionTitle id="dividends" title={t(copy, "dividends_title")} />
        <p className="text-[15px] text-ink-soft">
          {t(copy, "etf_yield_line", {
            yield: formatPercent(etf.trailing_yield),
            times: etf.payouts_12m,
            frequency: frequency[etf.frequency],
          })}
        </p>
        <DividendSection dividends={etf.dividends} years={5} text={uiStrings(copy)} />
      </section>

      <section aria-labelledby="dca" className="space-y-4">
        <SectionTitle id="dca" title={t(copy, "dca_title")} />
        <DcaCalculator code={etf.code} name={etf.name} text={uiStrings(copy)} />
      </section>

      <footer className="space-y-3 border-t border-rule pt-5 text-xs leading-relaxed text-muted">
        <p className="tabular-nums">
          {t(copy, "data_date", { date: etf.as_of })}　{t(copy, "sources_title")}：{etf.sources.join("；")}
        </p>
        <p>{etf.disclaimer}</p>
        <Link href="/etfs/" className="inline-block text-ink-soft hover:text-ink">
          ← {t(copy, "nav_etfs")}
        </Link>
      </footer>
    </article>
  );
}

function ReturnSection({ etf, copy }: { etf: EtfDoc; copy: Copy }) {
  const rows: [string, number | null][] = [
    [t(copy, "etf_return_ytd"), etf.returns.ytd],
    [t(copy, "etf_return_one_year"), etf.returns.one_year],
    [t(copy, "etf_return_three_year"), etf.returns.three_year],
    [t(copy, "etf_return_five_year"), etf.returns.five_year],
  ];
  return (
    <section aria-labelledby="returns" className="space-y-5">
      <SectionTitle id="returns" title={t(copy, "etf_return_title")} aside={t(copy, "data_date", { date: etf.as_of })} />
      <div>
        <p className="text-xs text-muted">{t(copy, "etf_price")}</p>
        <p className="text-[40px] font-semibold leading-none tabular-nums tracking-tight text-ink">{formatNumber(etf.close)}</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-8">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 border-b border-rule py-2 text-sm">
            <dt className="text-muted">{label}</dt>
            <dd className="font-medium tabular-nums text-ink">{signed(value)}</dd>
          </div>
        ))}
      </dl>
      <figure aria-label={t(copy, "etf_chart_aria", { years: 5 })}>
        <IndexChart series={etf.series} label={t(copy, "etf_price")} />
      </figure>
      <p className="text-xs leading-relaxed text-muted">{t(copy, "etf_return_note")}</p>
    </section>
  );
}
