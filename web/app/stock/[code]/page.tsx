import type { Metadata } from "next";
import Link from "next/link";

import DcaCalculator from "@/components/DcaCalculator";
import DividendSection from "@/components/DividendSection";
import HealthRow from "@/components/HealthRow";
import LearnList from "@/components/LearnList";
import LightMark from "@/components/LightMark";
import PercentileBar from "@/components/PercentileBar";
import RiverChartLazy from "@/components/RiverChartLazy";
import { getCopy, getIndex, getStock, t, uiStrings } from "@/lib/data";
import { formatOneDecimal } from "@/lib/format";
import type { Copy, Stock } from "@/lib/types";

// Only stocks in index.json exist; any other code is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return getIndex().map((s) => ({ code: s.code }));
}

type Params = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { code } = await params;
  const stock = getStock(code);
  return { title: `${stock.name} ${stock.code}`, description: stock.overview?.text ?? stock.valuation.summary };
}

export default async function StockPage({ params }: Params) {
  const { code } = await params;
  const stock = getStock(code);
  const copy = getCopy();

  return (
    <article className="space-y-5 sm:space-y-6">
      <header className="page-hero">
        <nav aria-label="breadcrumb" className="mb-4 text-sm text-muted">
          <Link href="/stocks/" className="hover:text-ink">
            {t(copy, "nav_stocks")}
          </Link>
          <span aria-hidden="true" className="mx-2">
            /
          </span>
          <span className="text-ink-soft">{stock.name}</span>
        </nav>
        <p className="text-sm tabular-nums text-muted">
          {stock.code}　{stock.industry}　{stock.market === "twse" ? "上市" : "上櫃"}
        </p>
        <h1 className="mt-1 text-[34px] font-semibold leading-tight tracking-tight text-ink">{stock.name}</h1>
        <p className="mt-1 text-sm tabular-nums text-muted">
          {t(copy, "close_as_of", { date: stock.as_of })}　
          <a
            href={realtimeQuoteUrl(stock)}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-ink"
          >
            {t(copy, "realtime_quote_link")}
            <span aria-hidden="true"> ↗</span>
          </a>
        </p>
        {stock.overview && (
          <div className="mt-3 flex items-center gap-3">
            <span className="flex gap-1.5">
              {stock.health.map((h) => (
                <LightMark key={h.dimension} light={h.light} label={h.light_label} size={11} />
              ))}
            </span>
            <span className="text-sm text-ink-soft">{stock.overview.text}</span>
          </div>
        )}
      </header>

      {/* quick jumps: the page is long on phones; sticks under the top bar */}
      <nav aria-label={t(copy, "jump_label")} className="sticky top-14 z-30 -mx-4 overflow-x-auto bg-paper/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
        <ul className="flex gap-2 whitespace-nowrap">
          {(["health", "valuation", "news", "dividends", "dca"] as const).map((id) => (
            <li key={id}>
              <a href={`#${id}`} className="block rounded-full border border-rule bg-surface px-3.5 py-1.5 text-sm text-ink-soft hover:border-stock hover:text-stock">
                {t(copy, `jump_${id}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <HealthSection stock={stock} copy={copy} />
      <ValuationSection stock={stock} copy={copy} />
      <NewsSection stock={stock} copy={copy} />
      <section aria-labelledby="dividends" className="space-y-4">
        <SectionTitle id="dividends" title={t(copy, "dividends_title")} />
        <DividendSection dividends={stock.dividends} years={stock.valuation.years ?? 5} text={uiStrings(copy)} />
      </section>
      <section aria-labelledby="dca" className="space-y-4">
        <SectionTitle id="dca" title={t(copy, "dca_title")} />
        <DcaCalculator code={stock.code} name={stock.name} text={uiStrings(copy)} />
      </section>
      <ShareEvents stock={stock} copy={copy} />
      <Footer stock={stock} copy={copy} />
    </article>
  );
}

/** External real-time quote page; we only show daily closes (PLAN.md: no real-time quotes). */
function realtimeQuoteUrl(stock: Stock): string {
  return `https://tw.stock.yahoo.com/quote/${stock.code}.${stock.market === "twse" ? "TW" : "TWO"}`;
}

const NEWS_WINDOW_DAYS = 30; // pipeline/config/summary.yaml window_days

function NewsSection({ stock, copy }: { stock: Stock; copy: Copy }) {
  const news = stock.news ?? [];
  return (
    <section aria-labelledby="news" className="space-y-4">
      <SectionTitle id="news" title={t(copy, "news_title")} />
      {news.length === 0 ? (
        <p className="text-sm text-ink-soft">{t(copy, "news_empty", { days: NEWS_WINDOW_DAYS })}</p>
      ) : (
        <ul>
          {news.map((n) => (
            <li key={`${n.date}-${n.time}-${n.subject}`} className="space-y-2 border-b border-rule py-4 last:border-b-0">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted">
                <span>
                  {n.date} {n.time.slice(0, 5)}
                </span>
                {n.clause && <span>{n.clause}</span>}
                {n.summary && <span className="border border-rule px-1.5 py-0.5 text-[11px] text-ink-soft">{t(copy, "news_ai")}</span>}
              </p>
              {n.summary ? (
                <ul className="space-y-1 text-[15px] leading-relaxed text-ink">
                  {n.summary.map((line, i) => (
                    <li key={i} className={i === 0 ? "font-medium" : "text-ink-soft"}>
                      {line}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">{n.subject}</p>
              )}
              <details className="text-sm">
                <summary className="cursor-pointer text-muted hover:text-ink">{t(copy, "news_original")}</summary>
                <div className="mt-2 space-y-2 border-l-2 border-rule pl-3 text-ink-soft">
                  <p className="whitespace-pre-line">
                    <span className="text-muted">{t(copy, "news_subject")}：</span>
                    {n.subject}
                  </p>
                  <p className="whitespace-pre-line text-[13px] leading-relaxed">{n.body}</p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <p>
        <a
          href={`${realtimeQuoteUrl(stock)}/news`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-ink underline underline-offset-2 hover:text-accent"
        >
          {t(copy, "news_more")}
          <span aria-hidden="true"> ↗</span>
        </a>
        <span className="ml-2 text-xs text-muted">{t(copy, "news_more_note")}</span>
      </p>
      <p className="text-xs leading-relaxed text-muted">{t(copy, "news_note")}</p>
    </section>
  );
}

function SectionTitle({ id, title, aside }: { id: string; title: string; aside?: string | null }) {
  return (
    <div className="section-title flex items-baseline justify-between gap-3 border-b border-rule pb-3">
      <h2 id={id} className="text-base font-semibold text-ink">
        {title}
      </h2>
      {aside && <span className="text-xs tabular-nums text-muted">{aside}</span>}
    </div>
  );
}

function HealthSection({ stock, copy }: { stock: Stock; copy: Copy }) {
  return (
    <section aria-labelledby="health">
      <SectionTitle id="health" title={t(copy, "health_title")} aside={stock.financials_period && t(copy, "health_period", { period: stock.financials_period })} />
      {stock.supported ? (
        <div>
          {stock.health.map((item) => (
            <HealthRow
              key={item.dimension}
              item={item}
              labels={copy.ui.value_labels}
              detailsLabel={t(copy, "show_details")}
              peerMedianLabel={t(copy, "peer_median")}
              statusLabels={{ green: t(copy, "metric_green"), yellow: t(copy, "metric_yellow"), red: t(copy, "metric_red") }}
            />
          ))}
        </div>
      ) : (
        <p className="py-4 text-ink-soft">{stock.unsupported_reason}</p>
      )}
    </section>
  );
}

function ValuationSection({ stock, copy }: { stock: Stock; copy: Copy }) {
  const v = stock.valuation;
  return (
    <section aria-labelledby="valuation" className="space-y-5">
      <SectionTitle id="valuation" title={t(copy, "valuation_title")} aside={v.dividend_yield_text} />
      {v.available && v.current !== null && v.percentile !== null ? (
        <>
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs text-muted">{v.metric_name}</p>
              <p className="text-[40px] font-semibold leading-none tabular-nums tracking-tight text-ink">
                {formatOneDecimal(v.current)}
                <span className="ml-1 text-lg font-normal text-muted">倍</span>
              </p>
            </div>
            <p className="pb-1 text-right text-base font-semibold text-accent">{v.label}</p>
          </div>
          <PercentileBar
            percentile={v.percentile}
            lowBelow={v.low_below}
            highAbove={v.high_above}
            labels={{ low: t(copy, "percentile_low"), mid: t(copy, "percentile_mid"), high: t(copy, "percentile_high") }}
          />
          <p className="text-[15px] text-ink-soft">{v.summary}</p>
          {v.series.length > 0 && (
            <figure aria-label={t(copy, "chart_aria", { years: v.years ?? "", metric: v.metric_name })} className="pt-2">
              <RiverChartLazy
                series={v.series}
                labels={{
                  price: t(copy, "chart_price"),
                  inner: t(copy, "chart_band_inner"),
                  outer: t(copy, "chart_band_outer"),
                  median: t(copy, "chart_median"),
                }}
              />
            </figure>
          )}
          <LearnList title={t(copy, "learn_title")} items={v.explain ?? []} />
          {v.notes.length > 0 && (
            <ul className="space-y-1 text-xs leading-relaxed text-muted">
              {v.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="text-ink-soft">{v.summary}</p>
      )}
    </section>
  );
}

function ShareEvents({ stock, copy }: { stock: Stock; copy: Copy }) {
  if (stock.share_events.length === 0 && stock.warnings.length === 0) return null;
  return (
    <section aria-labelledby="events" className="space-y-3">
      <SectionTitle id="events" title={t(copy, "share_events_title")} />
      <p className="text-xs text-muted">{t(copy, "share_events_body")}</p>
      <table className="w-full text-sm">
        <tbody>
          {stock.share_events.map((e) => (
            <tr key={`${e.date}-${e.kind}`} className="border-b border-rule last:border-b-0">
              <td className="py-1.5 pr-4 tabular-nums text-muted">{e.date}</td>
              <td className="py-1.5 pr-4 text-ink-soft">{copy.ui.share_event_kinds[e.kind]}</td>
              <td className="py-1.5 text-right tabular-nums text-ink-soft">1 : {e.ratio}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {stock.warnings.map((w) => (
        <p key={w} className="text-xs text-muted">
          {w}
        </p>
      ))}
    </section>
  );
}

function Footer({ stock, copy }: { stock: Stock; copy: Copy }) {
  return (
    <footer className="space-y-3 border-t border-rule pt-5 text-xs leading-relaxed text-muted">
      <p className="tabular-nums">
        {t(copy, "data_date", { date: stock.as_of })}
        {stock.financials_period && `　${t(copy, "financials_date", { period: stock.financials_period })}`}
        {`　${t(copy, "sources_title")}：${stock.sources.join("；")}`}
      </p>
      <p>{stock.disclaimer}</p>
      <Link href="/stocks/" className="inline-block text-ink-soft hover:text-ink">
        ← {t(copy, "nav_stocks")}
      </Link>
    </footer>
  );
}

