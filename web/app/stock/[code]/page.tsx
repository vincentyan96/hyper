import type { Metadata } from "next";
import Link from "next/link";
import { CHIPS_STORE_DAYS } from "@/lib/kline/indicators";
import GlassCard from "@/components/GlassCard";

import DcaCalculator from "@/components/DcaCalculator";
import StockWatchSwitch from "@/components/StockWatchSwitch";
import DividendSection, { dividendLines } from "@/components/DividendSection";
import { HealthDetail, HealthTile } from "@/components/HealthTiles";
import TilePicker from "@/components/TilePicker";
import Collapsible from "@/components/Collapsible";
import { MoodTitle } from "@/components/Mood";
import Info from "@/components/Info";
import Term from "@/components/Term";
import VolumeProfile from "@/components/VolumeProfile";
import WatchButton from "@/components/WatchButton";
import AnalysisTabs from "@/components/AnalysisTabs";
import BackLink from "@/components/BackLink";
import ModuleList from "@/components/ModuleList";
import KChart from "@/components/KChart";
import { LifecyclePanel, MoatPanel } from "@/components/IndustryView";
import {
  ChipsPanel,
  CompanyReportPanel,
  CreditPanel,
  FinanceRiskPanel,
  HoldersPanel,
  ReturnsPanel,
  StressPanel,
  overviewSummaries,
} from "@/components/StockAnalysis";
import StarNote from "@/components/StarNote";
import StockLogo from "@/components/StockLogo";
import PercentileBar from "@/components/PercentileBar";
import RiverChartLazy from "@/components/RiverChartLazy";
import Change from "@/components/Change";
import Footnote from "@/components/Footnote";
import GroupPeers from "@/components/GroupPeers";
import GroupTable from "@/components/GroupTable";
import { metricRows, rankGroup, stockGroups } from "@/lib/industry/groups";
import { rankingText } from "@/lib/industry/text";
import {
  getCopy,
  getDcaSeries,
  getGroups,
  getIndex,
  getStock,
  hasStock,
  t,
  uiStrings,
} from "@/lib/data";
import { getContent, summary } from "@/lib/content";
import { formatNumber, formatOneDecimal, formatPercent, formatPrice, formatSigned, formatSignedPercent } from "@/lib/format";
import { MODULES, type ModulePage } from "@/lib/modules/registry";
import type { Copy, Stock } from "@/lib/types";

const content = getContent();
const TABS = ["fundamental", "technical", "chips", "industry", "news", "risk", "outlook", "dca"] as const;
const foldLabels = { more: content.labels.more, less: content.labels.less };

// Only stocks in index.json exist; any other code is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  const codes = new Set([...getIndex().map((s) => s.code), ...Object.keys(getGroups().stocks)]);
  return [...codes].map((code) => ({ code }));
}

// peers listed on the stock page before "show all" (the stock itself is always listed)
const PEER_ROWS = 5;

// the three header actions: equal width, one row
const ACTION =
  "flex h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-surface px-3 text-[16px] font-medium text-ink hover:text-brand aria-pressed:text-brand";

type Params = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { code } = await params;
  if (!hasStock(code)) return { title: `${getGroups().stocks[code].name} ${code}` };
  const stock = getStock(code);
  return {
    title: `${stock.name} ${stock.code}`,
    description: stock.valuation.summary,
  };
}

export default async function StockPage({ params }: Params) {
  const { code } = await params;
  if (!hasStock(code)) return <LiteStock code={code} copy={getCopy()} />;
  const stock = getStock(code);
  const copy = getCopy();
  const overview = overviewSummaries(stock, copy, recentNews(stock));
  const closes = Object.fromEntries((stock.technical?.series ?? []).map((p) => [p.date, p.close]));

  return (
    <article className="wide-page space-y-6 sm:space-y-8">
      <header className="page-hero relative">
        <div className="hero-keep flex items-center justify-between">
          <BackLink href="/stocks/" label={t(copy, "nav_stocks")} />
          <StockWatchSwitch code={stock.code} label={t(copy, "watch_toggle")} />
        </div>
        {/* who and how much on the left; what to do and the key figures beside it on wide screens */}
        <div className="hero-keep mt-3 grid gap-6 md:grid-cols-2 md:items-end md:gap-10">
          <div className="hero-dims min-w-0">
            <div className="flex items-center gap-4">
              <span className="move-logo flex">
                <StockLogo name={stock.name} logo={stock.logo} abbr={stock.abbr} size={60} />
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="page-title move-name w-fit max-w-full truncate text-ink">{stock.name}</h1>
                <p className="mt-0.5 truncate text-[15px] tabular-nums text-muted">
                  {stock.code} · {stock.industry} · {stock.market === "twse" ? "上市" : "上櫃"}
                </p>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1.5 text-[17px]">
              {stock.price && (
                <>
                  <span className="w-full">
                    <span className="hero-number move-price w-fit tabular-nums text-ink">{formatPrice(stock.price.close)}</span>
                  </span>
                  <Change
                    value={stock.price.change}
                    text={`${formatPrice(Math.abs(stock.price.change))}（${formatPercent(Math.abs(stock.price.change_pct))}）`}
                  />
                </>
              )}
              <span className="text-[13px] tabular-nums text-muted">{t(copy, "close_latest", { date: stock.as_of })}</span>
            </div>
          </div>
          <div className="min-w-0 space-y-5">
            <div className="grid grid-cols-2 gap-2.5">
              <WatchButton
                code={stock.code}
                text={{ add: t(copy, "add_to_watchlist"), added: t(copy, "added_to_watchlist"), on: t(copy, "toast_watch_on", { name: stock.name }), off: t(copy, "toast_watch_off", { name: stock.name }), undo: t(copy, "toast_undo") }}
                className={ACTION}
              />
              <a href={realtimeQuoteUrl(stock)} target="_blank" rel="noopener noreferrer" className={`col-start-2 ${ACTION}`}>
                {t(copy, "realtime_quote_link")}
                <span aria-hidden="true">↗</span>
              </a>
            </div>
            <ConclusionCard stock={stock} copy={copy} />
          </div>
        </div>
      </header>

      <AnalysisTabs label={t(copy, "tabs_label")} tabs={TABS.map((id) => ({ id, label: t(copy, `tab_${id}`) }))}>
        <Modules
          page="stock-fundamental"
          copy={copy}
          nodes={{
            position: (
              <CompanyReportPanel
                report={stock.company_report}
                kind="position"
                group={stock.peer_table_group}
                copy={copy}
                fold={{ summary: reportSummary(stock, "position", copy), labels: foldLabels, info: (
                    <Info k="stock_position" date={stock.company_report?.created_at}>
                      {stock.company_report && (
                        <>
                          <span className="block">{t(copy, "cr_source", { year: stock.company_report.report_year })}</span>
                          <span className="block">{t(copy, "cr_outlook_prefix_note")}</span>
                          <span className="block">{t(copy, "cr_note")}</span>
                        </>
                      )}
                    </Info>
                  ),
                }}
              />
            ),
            health: <HealthSection stock={stock} copy={copy} />,
            peers: stockGroups(getGroups(), stock.code).length > 0 && <PeerTable stock={stock} copy={copy} />,
            valuation: <ValuationSection stock={stock} copy={copy} />,
            dividends: (
              <Collapsible
                id="dividends"
                title={t(copy, "dividends_title")}
                summary={dividendSummary(stock)}
                labels={foldLabels}
                info={
                  <Info
                    k="dividends"
                    date={stock.as_of}
                    now={dividendLines(stock.dividends, stock.valuation.years ?? 5, uiStrings(copy)).map((l) => (
                      <span key={l} className="block">{l}</span>
                    ))}
                  >
                    <span className="block">{uiStrings(copy).dividends_note}</span>
                  </Info>
                }
              >
                <DividendSection
                  bare
                  dividends={stock.dividends}
                  years={stock.valuation.years ?? 5}
                  text={uiStrings(copy)}
                />
              </Collapsible>
            ),
            events: (stock.share_events.length > 0 || stock.warnings.length > 0) && <ShareEvents stock={stock} copy={copy} />,
          }}
        />
        <Modules
          page="stock-technical"
          copy={copy}
          nodes={{
            kline: (
              <Collapsible
                id="kline"
                title={t(copy, "kline_title")}
                summary={overview.technical}
                labels={foldLabels}
                info={<Info k="kline" date={stock.as_of} />}
                defaultOpen
              >
                <KChart code={stock.code} text={uiStrings(copy)} foreignDays={CHIPS_STORE_DAYS} />
              </Collapsible>
            ),
            returns: stock.technical && (
              <ReturnsPanel
                tech={stock.technical}
                copy={copy}
                fold={{ summary: returnsSummary(stock, copy), labels: foldLabels, info: <Info k="technical" date={stock.as_of} />, defaultOpen: true }}
              />
            ),
            volume_profile: stock.volume_profile && (
              <Collapsible
                id="advanced"
                title={content.volume_profile.title}
                summary={summary("advanced", { days: stock.volume_profile.days })}
                labels={foldLabels}
                info={
                  <Info
                    k="volume_profile"
                    date={stock.volume_profile.end}
                    values={{ days: stock.volume_profile.days }}
                  />
                }
              >
                <VolumeProfile
                  profile={stock.volume_profile}
                  text={content.volume_profile}
                />
              </Collapsible>
            ),
          }}
        />
        <Modules
          page="stock-chips"
          copy={copy}
          nodes={{
            holders: (
              <HoldersPanel
                holders={stock.holders}
                chips={stock.chips}
                copy={copy}
                fold={{ summary: holdersSummary(stock, copy), labels: foldLabels, info: <Info k="holders" date={stock.holders?.date} />, defaultOpen: true }}
              />
            ),
            chips: (
              <ChipsPanel
                view="inst"
                chips={stock.chips}
                prices={closes}
                copy={copy}
                fold={{ summary: overview.chips, labels: foldLabels, info: <Info k="chips" date={stock.chips?.date} /> }}
              />
            ),
            margin: (
              <ChipsPanel
                view="margin"
                chips={stock.chips}
                prices={closes}
                copy={copy}
                fold={{ summary: marginSummary(stock, copy), labels: foldLabels, info: <Info k="margin" date={stock.chips?.date} /> }}
              />
            ),
          }}
        />
        <Modules
          page="stock-industry"
          copy={copy}
          nodes={{
            lifecycle: (
              <LifecyclePanel
                view={stock.industry_view}
                group={stockGroups(getGroups(), stock.code)[0]}
                copy={copy}
                fold={{ summary: lifecycleSummary(stock, copy), labels: foldLabels, info: <Info k="industry_lifecycle" date={stock.financials_period} />, defaultOpen: true }}
              />
            ),
            moat: (
              <MoatPanel
                view={stock.industry_view}
                copy={copy}
                fold={{ summary: moatSummary(stock, copy), labels: foldLabels, info: <Info k="industry_moat" date={stock.industry_view?.margin?.to} />, defaultOpen: true }}
              />
            ),
          }}
        />
        <Modules page="stock-news" copy={copy} nodes={{ news: <NewsSection stock={stock} copy={copy} /> }} />
        <Modules
          page="stock-risk"
          copy={copy}
          nodes={{
            finance: (
              <FinanceRiskPanel
                stock={stock}
                copy={copy}
                fold={{ summary: financeSummary(stock, copy), labels: foldLabels, info: <Info k="health" date={stock.financials_period} /> }}
              />
            ),
            credit: (
              <CreditPanel
                credit={stock.credit}
                copy={copy}
                fold={{
                  summary: stock.credit
                    ? t(copy, "risk_credit_summary", { ratio: formatPercent(stock.credit.borrowing_ratio) })
                    : t(copy, "overview_none"),
                  labels: foldLabels,
                  info: <Info k="credit" date={stock.credit?.period} />,
                }}
              />
            ),
            stress: (
              <StressPanel
                risk={stock.risk}
                stress={stock.stress}
                copy={copy}
                fold={{ summary: stressSummary(stock, copy), labels: foldLabels, info: <Info k="stress" date={stock.as_of} />, defaultOpen: true }}
              />
            ),
          }}
        />
        <Modules
          page="stock-outlook"
          copy={copy}
          nodes={{
            outlook: (
              <CompanyReportPanel
                report={stock.company_report}
                kind="outlook"
                capex={stock.capex_history}
                copy={copy}
                fold={{ summary: reportSummary(stock, "outlook", copy), labels: foldLabels, info: <Info k="outlook" date={stock.company_report?.created_at} />, defaultOpen: true }}
              />
            ),
          }}
        />
        <Modules
          page="stock-dca"
          copy={copy}
          nodes={{
            dca: (
              <Collapsible
                id="dca"
                title={t(copy, "dca_title")}
                summary={summary("dca")}
                labels={foldLabels}
                info={<Info k="dca" date={stock.as_of} />}
                defaultOpen
              >
                <DcaCalculator
                  code={stock.code}
                  name={stock.name}
                  text={uiStrings(copy)}
                  initialSeries={getDcaSeries(stock.code)}
                />
              </Collapsible>
            ),
          }}
        />
      </AnalysisTabs>
      <Footer stock={stock} copy={copy} />
    </article>
  );
}

/** Folded line of 產業生命週期: the primary group and its stage. */
function lifecycleSummary(stock: Stock, copy: Copy): string {
  const g = stockGroups(getGroups(), stock.code)[0];
  const stage = g?.lifecycle?.stage;
  if (!g) return t(copy, "overview_none");
  return stage ? `${g.name}・${t(copy, `iv_stage_${stage}`)}` : g.name;
}

/** Folded line of 競爭護城河: the latest gross margin and its 12-quarter average. */
function moatSummary(stock: Stock, copy: Copy): string {
  const m = stock.industry_view?.margin;
  if (!m) return t(copy, "overview_none");
  return `${t(copy, "iv_margin_latest")} ${formatPercent(m.latest)}，${t(copy, "iv_margin_mean")} ${formatPercent(m.mean)}`;
}

/** Folded line of the financial-risk module: debt ratio and current ratio. */
function financeSummary(stock: Stock, copy: Copy): string {
  const v = stock.health.find((h) => h.dimension === "safety")?.values;
  if (!v || v.debt_ratio == null || v.current_ratio == null) return t(copy, "overview_none");
  return t(copy, "risk_finance_summary", { debt: formatPercent(v.debt_ratio), current: formatPercent(v.current_ratio) });
}

/** Folded line of the stress test: one-year drawdown and the market's worst stretch. */
function stressSummary(stock: Stock, copy: Copy): string {
  if (!stock.risk) return t(copy, "overview_none");
  return t(copy, "risk_stress_summary", {
    current: formatSignedPercent(stock.risk.current_drawdown),
    beta: stock.stress?.beta != null ? formatNumber(stock.stress.beta, 2) : "—",
  });
}

/** Folded line of the holder distribution: foreign and board holdings. */
function holdersSummary(stock: Stock, copy: Copy): string {
  const h = stock.holders;
  if (!h) return t(copy, "holders_empty");
  const ratio = (k: string) => {
    const s = h.slices.find((x) => x.key === k);
    return s ? formatPercent(s.ratio) : "—";
  };
  return t(copy, "holders_summary", { foreign: ratio("foreign"), directors: ratio("directors") });
}

/** Folded line of the margin module: balances and their five-day change. */
function marginSummary(stock: Stock, copy: Copy): string {
  const m = stock.chips?.margin;
  if (!m) return t(copy, "chips_empty");
  return `${t(copy, "chips_margin_balance")} ${t(copy, "chips_lots", { lots: formatNumber(m.balance, 0) })}，${t(copy, "chips_change_5d", { change: formatSigned(m.change["5"]) })}`;
}

/** Folded line of the range-returns module: the 20-day and one-year changes. */
function returnsSummary(stock: Stock, copy: Copy): string {
  const r = stock.technical?.returns ?? {};
  return [["20", r["20"]], ["250", r["250"]]]
    .filter((x): x is [string, number] => typeof x[1] === "number")
    .map(([d, v]) => `${t(copy, `tech_return_${d}`)} ${formatSignedPercent(v)}`)
    .join("，");
}

/** One analysis tab: its modules in the reader's saved order (long press to rearrange). */
function Modules({
  page,
  nodes,
  copy,
}: {
  page: ModulePage;
  nodes: Record<string, React.ReactNode>;
  copy: Copy;
}) {
  return (
    <ModuleList
      page={page}
      items={MODULES[page]
        .filter((m) => nodes[m.id])
        .map((m) => ({ id: m.id, title: t(copy, m.title), node: nodes[m.id], wide: "wide" in m }))}
      bento
      labels={{
        edit: t(copy, "module_edit"),
        done: t(copy, "module_done"),
        reset: t(copy, "module_reset"),
        hint: t(copy, "module_hint"),
        tip: t(copy, "module_tip"),
        drag: t(copy, "module_drag"),
      }}
    />
  );
}

/** Folded line of an annual-report module: its first statement. */
function reportSummary(stock: Stock, kind: "position" | "outlook", copy: Copy): string {
  const r = stock.company_report;
  const first = r ? Object.values(r[kind]).flat()[0] : undefined;
  return first ? t(copy, `cr_summary_${kind}`, { first }) : t(copy, "cr_pending");
}

/** External real-time quote page; we only show daily closes (PLAN.md: no real-time quotes). */
function dividendSummary(stock: Stock): string {
  const y = stock.dividends.yield?.current ?? stock.valuation.dividend_yield;
  if (y === null || y === undefined) return summary("dividends_none");
  const next = stock.dividends.next;
  return next
    ? summary("dividends_next", { yield: formatPercent(y), date: next.ex_date })
    : summary("dividends", { yield: formatPercent(y) });
}

/** Announcements in the 30 days up to the stock's data date. */
function recentNews(stock: Stock): number {
  const since = new Date(Date.parse(stock.as_of) - 30 * 86400000)
    .toISOString()
    .slice(0, 10);
  return (stock.news ?? []).filter((n) => n.date >= since).length;
}

function realtimeQuoteUrl(stock: Stock): string {
  return `https://tw.stock.yahoo.com/quote/${stock.code}.${stock.market === "twse" ? "TW" : "TWO"}`;
}

function NewsSection({ stock, copy }: { stock: Stock; copy: Copy }) {
  const news = stock.news ?? [];
  const recent = recentNews(stock);
  return (
    <Collapsible
      id="news"
      title={t(copy, "news_title")}
      summary={
        recent ? summary("news", { count: recent }) : summary("news_none")
      }
      labels={foldLabels}
      info={<Info k="news" date={stock.as_of} />}
    >
      {news.length === 0 ? (
        <p className="text-sm text-ink-soft">{t(copy, "news_empty_since")}</p>
      ) : (
        <ul>
          {news.map((n) => (
            <li
              key={`${n.date}-${n.time}-${n.subject}`}
              className="space-y-2 border-b border-rule py-4 last:border-b-0"
            >
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted">
                <span>
                  {n.date} {n.time.slice(0, 5)}
                </span>
                {n.clause && <span>{n.clause}</span>}
                {n.summary && (
                  <span className="border border-rule px-1.5 py-0.5 text-xs text-ink-soft">
                    {t(copy, "news_ai")}
                  </span>
                )}
              </p>
              {n.summary ? (
                <ul className="space-y-1 text-[15px] leading-relaxed text-ink">
                  {n.summary.map((line, i) => (
                    <li
                      key={i}
                      className={i === 0 ? "font-medium" : "text-ink-soft"}
                    >
                      {line}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">
                  {n.subject}
                </p>
              )}
              <details className="text-sm">
                <summary className="cursor-pointer text-muted hover:text-ink">
                  {t(copy, "news_original")}
                </summary>
                <div className="mt-2 space-y-2 border-l-2 border-rule pl-3 text-ink-soft">
                  <p className="whitespace-pre-line">
                    <span className="text-muted">
                      {t(copy, "news_subject")}：
                    </span>
                    {n.subject}
                  </p>
                  <p className="whitespace-pre-line text-[13px] leading-relaxed">
                    {n.body}
                  </p>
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
        <span className="ml-2 text-xs text-muted">
          {t(copy, "news_more_note")}
        </span>
      </p>
      <Footnote label={t(copy, "news_note_short")}>
        <p>{t(copy, "news_note")}</p>
      </Footnote>
    </Collapsible>
  );
}

/** 財報健康: the four items together, with the same face as each item, and one bar per item. */
function HealthOverall({ stock, copy }: { stock: Stock; copy: Copy }) {
  if (!stock.health_mood) return null;
  const n = (m: string) => stock.health.filter((h) => h.mood === m).length;
  const fill = { green: "bg-good", yellow: "bg-fair", red: "bg-poor" } as const;
  return (
    <div className="pb-3 pt-1">
      <h3>
        <MoodTitle title={t(copy, "health_overall_title")} level={stock.health_mood} className="font-semibold text-ink" />
      </h3>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {stock.health.map((h) => (
          <span key={h.dimension} className={`h-2 flex-1 rounded-full ${h.mood ? fill[h.mood] : "bg-rule"}`} />
        ))}
      </div>
      <p className="mt-1.5 text-sm text-ink-soft">{t(copy, "health_overall_text", { green: n("green"), yellow: n("yellow"), red: n("red") })}</p>
    </div>
  );
}

function HealthSection({ stock, copy }: { stock: Stock; copy: Copy }) {
  return (
    <Collapsible
      id="health"
      title={t(copy, "health_title")}
      aside={
        stock.financials_period &&
        t(copy, "health_period", { period: stock.financials_period })
      }
      summary={
        stock.supported && stock.health[0]
          ? summary("health", { text: stock.health[0].text })
          : summary("health_unsupported")
      }
      labels={foldLabels}
      info={<Info k="health" date={stock.financials_period} />}
      defaultOpen
    >
      {stock.supported ? (
        <div>
          <HealthOverall stock={stock} copy={copy} />
          <TilePicker
            tiles={stock.health.map((item) => ({
              key: item.dimension,
              label: item.text,
              node: <HealthTile item={item} labels={copy.ui.value_labels} peerMedianLabel={t(copy, "peer_median")} />,
            }))}
          >
            {stock.health.map((item) => (
              <HealthDetail
                key={item.dimension}
                item={item}
                labels={copy.ui.value_labels}
                detailsLabel={t(copy, "show_details")}
                peerMedianLabel={t(copy, "peer_median")}
                noteLabel={t(copy, "cr_note_label")}
              />
            ))}
          </TilePicker>
        </div>
      ) : (
        <div className="space-y-3 py-2">
          <p className="text-ink-soft">{stock.unsupported_reason}</p>
          {stock.financial_basics && (
            <>
              <h3 className="text-sm font-semibold text-ink">
                {t(copy, "fin_title")}
              </h3>
              <dl className="grid grid-cols-3 gap-3 text-center">
                {(
                  [
                    [
                      <Term key="roe" k="roe" text={t(copy, "fin_roe")} />,
                      stock.financial_basics.roe
                        ? formatPercent(stock.financial_basics.roe.value)
                        : "—",
                    ],
                    [
                      <Term key="pb" k="pb" text={t(copy, "fin_pb")} />,
                      stock.financial_basics.pb
                        ? `${formatOneDecimal(stock.financial_basics.pb.current)} 倍`
                        : "—",
                    ],
                    [
                      <Term
                        key="yield"
                        k="dividend_yield"
                        text={t(copy, "fin_yield")}
                      />,
                      stock.financial_basics.dividend_yield !== null
                        ? formatPercent(stock.financial_basics.dividend_yield)
                        : "—",
                    ],
                  ] as [React.ReactElement, string][]
                ).map(([k, v]) => (
                  <div key={k.key} className="rounded-xl bg-paper p-3">
                    <dt className="text-[13px] text-muted">{k}</dt>
                    <dd className="mt-1.5 text-[22px] font-semibold tracking-tight tabular-nums text-ink">
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
              {stock.financial_basics.pb && (
                <p className="text-sm text-ink-soft">
                  {t(copy, "pb_line", {
                    pb: formatOneDecimal(stock.financial_basics.pb.current),
                    years: stock.valuation.years ?? 5,
                    pct: formatPercent(stock.financial_basics.pb.percentile),
                    label: stock.financial_basics.pb.label,
                  })}
                </p>
              )}
              <p className="text-xs text-muted">{t(copy, "fin_note")}</p>
            </>
          )}
        </div>
      )}
    </Collapsible>
  );
}

function ValuationSection({ stock, copy }: { stock: Stock; copy: Copy }) {
  const v = stock.valuation;
  const ready = v.available && v.current !== null && v.percentile !== null;
  return (
    <Collapsible
      id="valuation"
      title={t(copy, "valuation_title")}
      summary={
        ready
          ? summary("valuation", {
              metric: v.metric_name,
              current: formatOneDecimal(v.current),
              label: v.label ?? "",
            })
          : v.summary
      }
      labels={foldLabels}
      info={
        <Info
          k="valuation"
          date={stock.as_of}
          now={
            ready && (
              <>
                <span className="block">{v.summary}</span>
                {v.metric === "pe" && v.pb_position && (
                  <span className="block">
                    {t(copy, "pb_line", {
                      pb: formatOneDecimal(v.pb_position.current),
                      years: v.years ?? 5,
                      pct: formatPercent(v.pb_position.percentile),
                      label: v.pb_position.label,
                    })}
                  </span>
                )}
                {v.dividend_yield_text && <span className="block">{v.dividend_yield_text}</span>}
              </>
            )
          }
        >
          {v.notes.map((n) => (
            <span key={n} className="block">{n}</span>
          ))}
        </Info>
      }
    >
      {ready && v.current !== null && v.percentile !== null ? (
        <>
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs text-muted">
                <Term
                  k={v.metric === "pb" ? "pb" : "pe"}
                  text={v.metric_name}
                />
              </p>
              <p className="text-[40px] font-semibold leading-none tabular-nums tracking-tight text-ink">
                {formatOneDecimal(v.current)}
                <span className="ml-1 text-lg font-normal text-muted">倍</span>
              </p>
            </div>
            <p className="pb-1 text-right text-base font-semibold text-accent">
              {v.label}
            </p>
          </div>
          <PercentileBar
            percentile={v.percentile}
            lowBelow={v.low_below}
            highAbove={v.high_above}
            labels={{
              low: t(copy, "percentile_low"),
              mid: t(copy, "percentile_mid"),
              high: t(copy, "percentile_high"),
            }}
          />
          {v.series.length > 0 && (
            <figure
              aria-label={t(copy, "chart_aria", {
                years: v.years ?? "",
                metric: v.metric_name,
              })}
              className="pt-2"
            >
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
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
            <Term k="percentile" />
            <Term k="dividend_yield" />
            <Term k="valuation" />
          </p>
        </>
      ) : (
        <p className="text-ink-soft">{v.summary}</p>
      )}
    </Collapsible>
  );
}

function ShareEvents({ stock, copy }: { stock: Stock; copy: Copy }) {
  return (
    <Collapsible
      id="share-events"
      title={t(copy, "share_events_title")}
      summary={summary("share_events", { count: stock.share_events.length })}
      labels={foldLabels}
      info={
        <Info k="share_events" date={stock.as_of} now={<span className="block">{t(copy, "share_events_body")}</span>}>
          {stock.warnings.map((w) => (
            <span key={w} className="block">{w}</span>
          ))}
        </Info>
      }
    >
      <table className="w-full text-sm">
        <tbody>
          {stock.share_events.map((e) => (
            <tr
              key={`${e.date}-${e.kind}`}
              className="border-b border-rule last:border-b-0"
            >
              <td className="py-1.5 pr-4 tabular-nums text-muted">{e.date}</td>
              <td className="py-1.5 pr-4 text-ink-soft">
                {copy.ui.share_event_kinds[e.kind]}
              </td>
              <td className="py-1.5 text-right tabular-nums text-ink-soft">
                1 : {e.ratio}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Collapsible>
  );
}

function Footer({ stock, copy }: { stock: Stock; copy: Copy }) {
  return (
    <footer className="flex items-center gap-1 border-t border-rule pt-4 text-xs tabular-nums text-muted">
      <p>
        {t(copy, "data_date", { date: stock.as_of })}
        {stock.financials_period &&
          `　${t(copy, "financials_date", { period: stock.financials_period })}`}
      </p>
      <StarNote label={t(copy, "footer_note_label")}>
        <span className="block">{`${t(copy, "sources_title")}：${stock.sources.join("；")}`}</span>
        <span className="block">{stock.disclaimer}</span>
      </StarNote>
    </footer>
  );
}

function ConclusionCard({ stock, copy }: { stock: Stock; copy: Copy }) {
  const v = stock.valuation;
  const eps =
    stock.eps_ttm ??
    stock.health.find((h) => h.dimension === "growth")?.values.eps_ttm ??
    null;
  const cells: [React.ReactElement, string][] = [
    [
      <Term key="eps" k="eps_ttm" text={t(copy, "conclusion_eps")} />,
      eps !== null && eps !== undefined ? `${formatOneDecimal(eps)} 元` : "—",
    ],
    [
      <Term key="val" k="percentile" text={t(copy, "conclusion_valuation")} />,
      v.available && v.label ? v.label : "—",
    ],
    [
      <Term
        key="yield"
        k="dividend_yield"
        text={t(copy, "conclusion_yield")}
      />,
      v.dividend_yield !== null ? formatPercent(v.dividend_yield) : "—",
    ],
  ];
  return (
    <GlassCard aria-labelledby="conclusion">
      <h2 id="conclusion" className="sr-only">
        {t(copy, "conclusion_title")}
      </h2>
      <dl className="grid grid-cols-3 divide-x divide-rule text-center">
        {cells.map(([k, val]) => (
          <div key={k.key} className="px-2">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums text-ink">
              {val}
            </dd>
          </div>
        ))}
      </dl>
    </GlassCard>
  );
}

// the lite page's own row: the exchange and MOPS figures
function peerText(copy: Copy) {
  return {
    name: t(copy, "table_name"),
    eps: t(copy, "group_col_eps"),
    pe: t(copy, "group_col_pe"),
    gm: t(copy, "group_col_gm"),
  };
}

function peerRankingText(copy: Copy) {
  return {
    ...rankingText(copy),
    switch_label: t(copy, "peer_switch_label"),
    primary: t(copy, "peer_primary"),
    open_group: t(copy, "peer_open_group"),
  };
}

/** The stock's groups, each ranked on the industry page's five metrics. */
function peerOptions(code: string) {
  const doc = getGroups();
  return stockGroups(doc, code).map((g) => ({ key: g.key, name: g.name, count: g.count, rows: rankGroup(metricRows(doc, g)) }));
}

function PeerTable({ stock, copy }: { stock: Stock; copy: Copy }) {
  const doc = getGroups();
  const options = peerOptions(stock.code);
  return (
    <Collapsible
      id="peers"
      title={t(copy, "peer_table_title")}
      aside={options[0].name}
      summary={summary("peers", { industry: options[0].name, count: options[0].count })}
      labels={foldLabels}
      info={<Info k="peers" date={doc.as_of ?? stock.as_of} />}
    >
      <GroupPeers options={options} self={stock.code} limit={PEER_ROWS} text={peerRankingText(copy)} />
    </Collapsible>
  );
}

// Stocks outside config/universe.yaml: the exchange and MOPS figures of groups.json and the peers.
function LiteStock({ code, copy }: { code: string; copy: Copy }) {
  const doc = getGroups();
  const s = doc.stocks[code];
  const groups = stockGroups(doc, code);
  return (
    <article className="wide-page space-y-5 sm:space-y-6">
      <header className="page-hero space-y-1.5">
        <div className="flex items-center gap-2">
          <BackLink href="/stocks/" label={t(copy, "nav_stocks")} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold leading-tight tracking-tight text-ink">{s.name}</h1>
            <p className="text-xs tabular-nums text-muted">{code}</p>
          </div>
        </div>
        <p className="text-sm text-ink-soft">{t(copy, "lite_note")}</p>
      </header>
      <GlassCard>
        <GroupTable rows={[{ code, name: s.name, eps: s.eps, pe: s.pe, gross_margin: s.gross_margin, covered: false }]} text={peerText(copy)} self={code} />
      </GlassCard>
      {s.groups.length > 0 && (
        <p className="text-sm text-ink-soft">
          {t(copy, "lite_groups")}：
          {s.groups.map((k, i) => {
            const g = doc.groups.find((x) => x.key === k && x.kind !== "tag");
            return g ? (
              <span key={k}>
                {i > 0 && "、"}
                <Link href={`/industry/${k}/`} className="text-brand hover:underline">{g.name}</Link>
              </span>
            ) : null;
          })}
        </p>
      )}
      {groups.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-ink">{t(copy, "peer_table_title")}</h2>
          <GroupPeers options={peerOptions(code)} self={code} limit={PEER_ROWS} text={peerRankingText(copy)} />
            </section>
      )}
      <footer className="space-y-3 border-t border-rule pt-5 text-xs leading-relaxed text-muted">
        <p className="tabular-nums">
          {t(copy, "data_date", { date: doc.as_of ?? "—" })}
          {s.period && `　${t(copy, "lite_period", { period: s.period })}`}
        </p>
        <p>{copy.disclaimer}</p>
      </footer>
    </article>
  );
}
