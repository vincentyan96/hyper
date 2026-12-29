import FlagGate from "@/components/FlagGate";
import type { Metadata } from "next";
import Link from "next/link";
import GlassCard from "@/components/GlassCard";

import AddToPortfolio from "@/components/AddToPortfolio";
import DcaCalculator from "@/components/DcaCalculator";
import DividendSection from "@/components/DividendSection";
import IndexChart from "@/components/IndexChartLazy";
import More from "@/components/More";
import RangeBar from "@/components/RangeBar";
import Info from "@/components/Info";
import Term from "@/components/Term";
import {
  getCopy,
  getDcaSeries,
  getEtf,
  getEtfs,
  t,
  uiStrings,
} from "@/lib/data";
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

function SectionTitle({
  id,
  title,
  aside,
  info,
}: {
  id: string;
  title: string;
  aside?: string;
  info?: React.ReactNode;
}) {
  return (
    <div className="section-title flex items-center justify-between gap-3 border-b border-rule pb-2.5">
      <h2 id={id} className="text-base font-semibold text-ink">
        {title}
      </h2>
      <span className="flex items-center gap-2">
        {aside && (
          <span className="text-xs tabular-nums text-muted">{aside}</span>
        )}
        {info}
      </span>
    </div>
  );
}

export default async function EtfPage({ params }: Params) {
  const { code } = await params;
  const etf = getEtf(code);
  const copy = getCopy();
  const frequency = copy.ui.etf_frequency as Record<string, string>;
  const indexName =
    etf.index && etf.index !== "不適用"
      ? etf.index
      : t(copy, "etf_index_active");

  return (
    <FlagGate flag="etf" closed={t(copy, "etf_closed")}>
    <article className="space-y-3 sm:space-y-4">
      <header className="page-hero">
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
        <h1 className="mt-1 text-2xl font-semibold sm:text-[30px] leading-tight tracking-tight text-ink">
          {etf.name}
        </h1>
        <p className="mt-2">
          <AddToPortfolio
            code={etf.code}
            text={{
              add: t(copy, "add_to_portfolio"),
              added: t(copy, "added_to_portfolio"),
            }}
            className="rounded-full border border-rule bg-surface px-3 py-1 text-sm text-ink hover:border-brand hover:text-brand aria-pressed:text-brand"
          />
        </p>
        <dl className="mt-3 flex gap-2 text-sm text-ink-soft">
          <dt className="shrink-0 text-muted">
            <Term k="tracking_index" text={t(copy, "etf_index")} />
          </dt>
          <dd>{indexName}</dd>
        </dl>
        {etf.saving_rank && etf.saving_accounts && (
          <p className="mt-1 text-sm text-muted">
            {t(copy, "etf_saving_rank", {
              rank: etf.saving_rank,
              accounts: formatNumber(etf.saving_accounts, 0),
            })}
          </p>
        )}
      </header>

      <NowSection etf={etf} copy={copy} frequency={frequency[etf.frequency]} />
      <ReturnSection etf={etf} copy={copy} />

      <GlassCard aria-labelledby="dividends" className="space-y-4">
        <SectionTitle
          id="dividends"
          title={t(copy, "etf_q_dividends")}
          info={
            <Info
              k="dividend_yield"
              date={etf.as_of}
              now={
                etf.trailing_yield !== null && (
                  <span className="block">
                    {t(copy, "etf_yield_line", {
                      yield: formatPercent(etf.trailing_yield),
                      times: etf.payouts_12m,
                      frequency: frequency[etf.frequency],
                    })}
                  </span>
                )
              }
            />
          }
        />
        {etf.trailing_yield !== null && (
          <p className="text-lg font-medium leading-relaxed text-ink">
            {t(copy, "etf_lead_yield", {
              amount: formatNumber(MONEY * etf.trailing_yield, 0),
              times: etf.payouts_12m,
            })}
          </p>
        )}
        <p className="text-sm text-ink-soft">
          <Term k="dividend_yield" text={t(copy, "etf_table_yield")} />
          <span className="ml-2">
            {t(copy, "etf_yield_line", {
              yield: formatPercent(etf.trailing_yield),
              times: etf.payouts_12m,
              frequency: frequency[etf.frequency],
            })}
          </span>
        </p>
        <More label={t(copy, "more")}>
          <DividendSection
            dividends={etf.dividends}
            years={5}
            text={uiStrings(copy)}
          />
        </More>
      </GlassCard>

      <GlassCard aria-labelledby="dca" className="space-y-4">
        <SectionTitle
          id="dca"
          title={t(copy, "etf_q_dca")}
          info={<Info k="dca" date={etf.as_of} />}
        />
        <DcaCalculator
          code={etf.code}
          name={etf.name}
          text={uiStrings(copy)}
          initialSeries={getDcaSeries(etf.code)}
        />
      </GlassCard>

      <footer className="space-y-3 border-t border-rule pt-5 text-xs leading-relaxed text-muted">
        <p className="tabular-nums">
          {t(copy, "data_date", { date: etf.as_of })}　
          {t(copy, "sources_title")}：{etf.sources.join("；")}
        </p>
        <p>{etf.disclaimer}</p>
        <Link
          href="/etfs/"
          className="inline-block text-ink-soft hover:text-ink"
        >
          ← {t(copy, "nav_etfs")}
        </Link>
      </footer>
    </article>
    </FlagGate>
  );
}

// money examples use one fixed amount so different ETFs read the same way
const MONEY = 1_000_000;
const wan = (v: number) => formatNumber(v / 10_000, 0);

function NowSection({
  etf,
  copy,
  frequency,
}: {
  etf: EtfDoc;
  copy: Copy;
  frequency: string;
}) {
  const closes = etf.series.map((p) => p.close);
  const low = Math.min(...closes, etf.close);
  const high = Math.max(...closes, etf.close);
  const years = Math.max(
    1,
    Math.round(
      (Date.parse(etf.as_of) - Date.parse(etf.series[0]?.date ?? etf.as_of)) /
        (365.25 * 86400000),
    ),
  );
  const pos = high > low ? (etf.close - low) / (high - low) : 0.5;
  const r1 = etf.returns.one_year;
  return (
    <GlassCard aria-labelledby="now" className="space-y-4">
      <SectionTitle
        id="now"
        title={t(copy, "etf_q_now")}
        aside={t(copy, "data_date", { date: etf.as_of })}
        info={
          <Info
            k="price_range"
            date={etf.as_of}
            now={
              closes.length > 1 && (
                <span className="block">
                  {t(copy, "etf_lead_price", {
                    price: formatNumber(etf.close),
                    years,
                    pos: formatPercent(pos),
                  })}
                </span>
              )
            }
          />
        }
      />
      {r1 !== null && (
        <p className="text-xl font-semibold leading-relaxed text-ink">
          {t(copy, "etf_lead_return", {
            value: wan(MONEY * (1 + r1)),
            pct: signed(r1),
          })}
        </p>
      )}
      {etf.trailing_yield !== null && (
        <p className="text-[15px] leading-relaxed text-ink-soft">
          {t(copy, "etf_lead_yield", {
            amount: formatNumber(MONEY * etf.trailing_yield, 0),
            times: etf.payouts_12m,
          })}
          <span className="text-muted">（{frequency}）</span>
        </p>
      )}
      {closes.length > 1 && (
        <>
          <p className="text-[15px] leading-relaxed text-ink-soft">
            {t(copy, "etf_lead_price", {
              price: formatNumber(etf.close),
              years,
              pos: formatPercent(pos),
            })}
          </p>
          <RangeBar
            low={low}
            high={high}
            current={etf.close}
            text={{
              low: formatNumber(low),
              high: formatNumber(high),
              current: formatNumber(etf.close),
            }}
            labels={{
              low: t(copy, "range_low"),
              high: t(copy, "range_high"),
              now: t(copy, "range_now"),
            }}
          />
        </>
      )}
      <div className="space-y-1.5 rounded-xl bg-paper p-3 text-sm">
        <p className="text-xs text-muted">{t(copy, "etf_terms_title")}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-ink-soft">
          <Term k="expense_ratio" />
          <Term k="premium_discount" />
          <Term k="total_return" />
        </p>
        <p className="text-xs text-muted">{t(copy, "etf_pending")}</p>
      </div>
    </GlassCard>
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
    <GlassCard aria-labelledby="returns" className="space-y-4">
      <SectionTitle
        id="returns"
        title={t(copy, "etf_return_title")}
        info={
          <Info
            k="total_return"
            date={etf.as_of}
            now={
              <span className="block">
                {t(copy, "etf_return_one_year")} {signed(etf.returns.one_year)}
              </span>
            }
          />
        }
      />
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-rule text-xs text-muted">
            <th scope="col" className="py-2 text-left font-normal">
              {t(copy, "etf_col_period")}
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              <span className="inline-flex justify-end">
                <Term k="total_return" text={t(copy, "etf_col_return")} />
              </span>
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              {t(copy, "etf_col_money")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-rule last:border-b-0">
              <th
                scope="row"
                className="py-2.5 text-left font-normal text-ink-soft"
              >
                {label}
              </th>
              <td className="py-2.5 text-right tabular-nums text-ink-soft">
                {signed(value)}
              </td>
              <td className="py-2.5 text-right font-semibold tabular-nums text-ink">
                {value === null
                  ? "—"
                  : t(copy, "etf_money", { value: wan(MONEY * (1 + value)) })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <More label={t(copy, "more")}>
        <div>
          <p className="text-xs text-muted">{t(copy, "etf_price")}</p>
          <p className="text-[32px] font-semibold leading-none tabular-nums tracking-tight text-ink">
            {formatNumber(etf.close)}
          </p>
        </div>
        <figure aria-label={t(copy, "etf_chart_aria", { years: 5 })}>
          <IndexChart series={etf.series} label={t(copy, "etf_price")} />
        </figure>
        <p className="text-xs leading-relaxed text-muted">
          {t(copy, "etf_return_note")}
        </p>
      </More>
    </GlassCard>
  );
}
