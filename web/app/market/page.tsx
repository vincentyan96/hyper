import type { Metadata } from "next";
import Link from "next/link";

import IndexChart from "@/components/IndexChartLazy";
import InfoTip from "@/components/InfoTip";
import StatusBadge from "@/components/StatusBadge";
import More from "@/components/More";
import Change from "@/components/Change";
import RangeBar from "@/components/RangeBar";
import Tabs from "@/components/Tabs";
import Term from "@/components/Term";
import ModuleList from "@/components/ModuleList";
import PercentileBar from "@/components/PercentileBar";
import { getCopy, getIndex, getMarket, t } from "@/lib/data";
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import { MODULES } from "@/lib/modules/registry";
import type {
  Attribution,
  AttributionStock,
  Copy,
  CycleSignal,
  CycleSummary,
  BalanceSummary,
  ForeignSummary,
  MarketDoc,
  MarketEvent,
  MarketReport,
  MarketValuation,
  ValuationPosition,
  Zone,
} from "@/lib/types";

const copy = getCopy();

// TAIFEX daily closing VIX for the current month (we only link out until use is authorised)
const VIX_URL = "https://www.taifex.com.tw/cht/7/vixMinNew";
const terms = copy.ui.terms as unknown as Record<string, string>;
const rangeLabels = {
  low: t(copy, "range_low"),
  high: t(copy, "range_high"),
  now: t(copy, "range_now"),
};

export const metadata: Metadata = { title: t(copy, "market_title") };

function signed(fraction: number | null): string {
  if (fraction === null) return "—";
  return `${fraction > 0 ? "+" : ""}${formatPercent(fraction)}`;
}

// Direction of an indicator versus its previous value: a neutral arrow, never good / bad (spec 4.5)
function Trend({
  now,
  prev,
}: {
  now: number | null | undefined;
  prev: number | null | undefined;
}) {
  if (now === null || now === undefined || prev === null || prev === undefined)
    return null;
  const d = now - prev;
  const sym = d > 0 ? "↑" : d < 0 ? "↓" : "→";
  const label =
    d > 0
      ? t(copy, "trend_up")
      : d < 0
        ? t(copy, "trend_down")
        : t(copy, "trend_flat");
  return (
    <span
      title={label}
      aria-label={label}
      className="ml-1 text-sm font-semibold text-muted"
    >
      {sym}
    </span>
  );
}

type Badge = { level: "low" | "mid" | "high" | "none"; badge: string };

// ⓘ body for an indicator status: what it is, how it is computed, thresholds, where it falls now (spec 4.6)
function StatusInfo({
  status,
}: {
  status?: { what: string; calc: string; rule: string; now: string } | null;
}) {
  if (!status) return null;
  return (
    <>
      <span className="block">{status.what}</span>
      <span className="block">{status.calc}</span>
      {status.rule && <span className="block">{status.rule}</span>}
      <span className="block font-medium text-ink">{status.now}</span>
    </>
  );
}

function Info({
  date,
  children,
}: {
  date?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <InfoTip
      label={t(copy, "info_label")}
      disclaimer={t(copy, "info_disclaimer")}
    >
      {children}
      {date && (
        <span className="block text-xs text-muted">
          {t(copy, "info_date", { date })}
        </span>
      )}
    </InfoTip>
  );
}

function PanelHead({
  title,
  tip,
  date,
  status,
  children,
}: {
  title: string;
  tip?: string;
  date?: string | null;
  status?:
    (Badge & { what: string; calc: string; rule: string; now: string }) | null;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold text-ink">
        {title}
        {status && <StatusBadge level={status.level} text={status.badge} />}
      </h3>
      <Info date={date}>
        {tip && <span className="block">{tip}</span>}
        <StatusInfo status={status} />
        {children}
      </Info>
    </div>
  );
}

function SectionTitle({
  id,
  title,
  aside,
  date,
  children,
}: {
  id: string;
  title: string;
  aside?: string;
  date?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <div className="section-title flex items-center justify-between gap-3 border-b border-rule pb-3">
      <h2 id={id} className="text-base font-semibold text-ink">
        {title}
      </h2>
      <span className="flex items-center gap-2">
        {aside && (
          <span className="text-xs tabular-nums text-muted">{aside}</span>
        )}
        <Info date={date}>{children}</Info>
      </span>
    </div>
  );
}

function moduleLabels() {
  return {
    edit: t(copy, "module_edit"),
    done: t(copy, "module_done"),
    reset: t(copy, "module_reset"),
    up: t(copy, "module_up"),
    down: t(copy, "module_down"),
    hint: t(copy, "module_hint"),
  };
}

// Registry order and titles; modules without data are left out.
function modules(
  page: "market" | "market-analysis",
  nodes: Record<string, React.ReactNode>,
) {
  return MODULES[page]
    .filter((m) => nodes[m.id])
    .map((m) => ({ id: m.id, title: t(copy, m.title), node: nodes[m.id] }));
}

export default function MarketPage() {
  const market = getMarket();
  return (
    <article className="space-y-5 sm:space-y-6">
      <header className="page-hero space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-[28px] font-semibold tracking-tight text-ink">
            {t(copy, "market_title")}
          </h1>
          <Link
            href="/market/guide/"
            className="text-sm text-brand underline-offset-4 hover:underline"
          >
            {t(copy, "guide_title")}
          </Link>
        </div>
        {market.index && (
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
            <span className="text-xs text-muted">
              {t(copy, "snapshot_index")}
            </span>
            <span className="font-display text-[40px] font-semibold leading-none tabular-nums text-ink">
              {formatNumber(market.index.close)}
            </span>
            <Change
              value={market.index.change}
              text={`${formatNumber(Math.abs(market.index.change ?? 0))}（${formatPercent(Math.abs(market.index.change_pct ?? 0))}）`}
            />
            {market.valuation?.pe?.status && (
              <span className="not-hero">
                <StatusBadge
                  level={market.valuation.pe.status.level}
                  text={`${t(copy, "hero_valuation")} ${market.valuation.pe.status.badge}`}
                />
              </span>
            )}
          </div>
        )}
      </header>
      <Tabs labels={[t(copy, "view_summary"), t(copy, "view_analysis")]}>
        <ModuleList
          page="market"
          items={modules("market", {
            report: market.report && <ReportSection report={market.report} />,
            ahead: <EventsAheadSection events={market.events_3m} />,
            alerts: <AlertsSection market={market} />,
            week: <EventsSection market={market} />,
          })}
          labels={moduleLabels()}
        />
        <div className="space-y-5 sm:space-y-6">
          <p className="rounded-xl bg-surface px-4 py-2 text-xs text-muted shadow-sm">
            {t(copy, "trend_legend")}
          </p>
          <ModuleList
            page="market-analysis"
            items={modules("market-analysis", {
              move: <MoveSection market={market} />,
              position: (
                <section aria-labelledby="position" className="space-y-4">
                  <SectionTitle
                    id="position"
                    title={t(copy, "mkt_position_title")}
                  />
                  <Tabs
                    labels={[
                      t(copy, "tab_valuation"),
                      t(copy, "tab_thermo"),
                      t(copy, "tab_cycle"),
                      t(copy, "tab_vix"),
                    ]}
                  >
                    {market.valuation ? (
                      <MarketValuationSection
                        mv={market.valuation}
                        market={market}
                        copy={copy}
                      />
                    ) : (
                      <p className="text-ink-soft">—</p>
                    )}
                    {market.thermometer ? (
                      <ThermometerSection market={market} copy={copy} />
                    ) : (
                      <p className="text-ink-soft">—</p>
                    )}
                    {market.cycle ? (
                      <CycleSection cycle={market.cycle} copy={copy} />
                    ) : (
                      <p className="text-ink-soft">—</p>
                    )}
                    <div className="space-y-3">
                      {market.vix && (
                        <>
                          <PanelHead
                            title={t(copy, "dash_vix")}
                            tip={terms.us_vix}
                            date={market.vix.as_of}
                            status={market.vix_position?.status}
                          />
                          <p className="flex items-baseline gap-2">
                            <span className="font-display text-[34px] font-semibold tabular-nums text-ink">
                              {formatNumber(market.vix.close)}
                            </span>
                            <Trend
                              now={market.vix.close}
                              prev={market.vix_position?.prev}
                            />
                          </p>
                        </>
                      )}
                      <p className="text-sm text-ink-soft">
                        {t(copy, "vix_pending")}
                      </p>
                      <p>
                        <a
                          href={VIX_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-ink underline underline-offset-2 hover:text-brand"
                        >
                          {t(copy, "vix_link")}
                          <span aria-hidden="true"> ↗</span>
                        </a>
                        <span className="ml-2 text-xs text-muted">
                          {t(copy, "vix_link_note")}
                        </span>
                      </p>
                    </div>
                  </Tabs>
                </section>
              ),
              index: market.index && (
                <IndexSection index={market.index} copy={copy} />
              ),
              attribution: market.attribution && (
                <AttributionSection attr={market.attribution} copy={copy} />
              ),
              flows: (market.margin || market.foreign) && (
                <FlowsSection market={market} copy={copy} />
              ),
            })}
            labels={moduleLabels()}
          />
        </div>
      </Tabs>
      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </article>
  );
}

function AlertsSection({ market }: { market: MarketDoc }) {
  const on = market.alerts.filter((a) => a.on);
  const off = market.alerts.filter((a) => !a.on);
  return (
    <section aria-labelledby="alerts" className="space-y-4">
      <SectionTitle
        id="alerts"
        title={t(copy, "alert_title")}
        aside={t(copy, "alert_count", {
          on: on.length,
          total: market.alerts.length,
        })}
      >
        <p>{t(copy, "alert_note")}</p>
      </SectionTitle>
      <ul className="space-y-2">
        {on.map((a) => (
          <li key={a.key} className="rounded-xl bg-paper p-3">
            <p className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-ink-soft">
              {a.rule}
              <StatusBadge level={a.level} text={a.badge} />
            </p>
            <p className="mt-0.5 text-[15px] font-semibold leading-relaxed text-ink">
              {a.text}
            </p>
          </li>
        ))}
        {off.map((a) => (
          <li
            key={a.key}
            className="flex items-start gap-2 rounded-xl bg-paper p-3 text-sm text-ink-soft"
          >
            <span aria-hidden="true" className="text-muted">
              ○
            </span>
            <span className="flex flex-1 flex-wrap items-center justify-between gap-2">
              {a.rule}
              <StatusBadge level={a.level} text={a.badge} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EventsSection({ market }: { market: MarketDoc }) {
  return (
    <section aria-labelledby="events" className="space-y-3">
      <SectionTitle id="events" title={t(copy, "events_title")} />
      {market.events.length ? (
        <ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-ink">
          {market.events.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-soft">{t(copy, "events_none")}</p>
      )}
      <p className="text-xs text-muted">{t(copy, "events_note")}</p>
    </section>
  );
}

function MoveSection({ market }: { market: MarketDoc }) {
  return (
    <section aria-labelledby="move" className="space-y-5">
      <SectionTitle id="move" title={t(copy, "move_title")} />
      <div className="grid gap-6 lg:grid-cols-2">
        {market.periods ? (
          <PeriodPanel periods={market.periods} market={market} copy={copy} />
        ) : (
          <div />
        )}
        <DashboardPanel market={market} copy={copy} />
      </div>
      <div className="space-y-2 border-t border-rule pt-4">
        <h3 className="text-sm font-semibold text-ink">
          {t(copy, "move_events")}
        </h3>
        {market.events.length ? (
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-soft">
            {market.events.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">{t(copy, "events_none")}</p>
        )}
      </div>
      <p className="text-sm font-medium text-ink-soft">
        {t(copy, "periods_disclaimer")}
      </p>
    </section>
  );
}

function IndexSection({
  index,
  copy,
}: {
  index: NonNullable<MarketDoc["index"]>;
  copy: Copy;
}) {
  const stats: [string, string][] = [
    [
      t(copy, "market_change"),
      `${index.change !== null && index.change > 0 ? "+" : ""}${formatNumber(index.change)}（${signed(index.change_pct)}）`,
    ],
    [t(copy, "market_ytd"), signed(index.ytd)],
    [
      t(copy, "market_total_return", { years: index.years }),
      signed(index.total_return_years),
    ],
    [t(copy, "market_from_high"), signed(index.from_high_52w)],
    [t(copy, "market_from_low"), signed(index.from_low_52w)],
  ];
  return (
    <section aria-labelledby="index" className="space-y-5">
      <SectionTitle
        id="index"
        title={t(copy, "market_index_title")}
        date={index.as_of}
      />
      <div className="flex flex-wrap gap-3">
        <div className="space-y-1">
          <p className="text-xs text-muted">{t(copy, "market_ytd")}</p>
          <Change
            value={index.ytd}
            size="lg"
            text={formatPercent(Math.abs(index.ytd ?? 0))}
          />
        </div>
      </div>
      <RangeBar
        low={index.ytd_low}
        high={index.ytd_high}
        current={index.close}
        text={{
          low: formatNumber(index.ytd_low, 0),
          high: formatNumber(index.ytd_high, 0),
          current: formatNumber(index.close, 0),
        }}
        labels={{
          ...rangeLabels,
          low: t(copy, "range_ytd_low"),
          high: t(copy, "range_ytd_high"),
        }}
      />
      <More label={t(copy, "more")}>
        <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          {stats.map(([label, value]) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-3 border-b border-rule py-2 text-sm"
            >
              <dt className="text-muted">{label}</dt>
              <dd className="font-medium tabular-nums text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        <figure
          aria-label={t(copy, "market_chart_aria", { years: index.years })}
        >
          <IndexChart series={index.series} label={t(copy, "snapshot_index")} />
        </figure>
      </More>
    </section>
  );
}

function signedPoints(points: number): string {
  return `${points > 0 ? "+" : points < 0 ? "-" : ""}${formatOneDecimal(Math.abs(points))}`;
}

function AttributionSection({ attr, copy }: { attr: Attribution; copy: Copy }) {
  const covered = new Set(getIndex().map((s) => s.code));
  const summaryKey =
    attr.change > 0
      ? "attr_summary_up"
      : attr.change < 0
        ? "attr_summary_down"
        : "attr_summary_flat";
  const top = attr.industries.filter((i) => i.points > 0).slice(0, 5);
  const bottom = attr.industries.filter((i) => i.points < 0).slice(-5);
  const maxIndustry = Math.max(
    ...attr.industries.map((i) => Math.abs(i.points)),
    1,
  );
  const industryRows = (rows: Attribution["industries"]) => (
    <ul className="space-y-1.5">
      {rows.map((i) => (
        <li
          key={i.name}
          className="grid grid-cols-[6.5rem_1fr_4.5rem] items-center gap-3 text-sm"
        >
          <span className="truncate text-ink-soft">{i.name}</span>
          <span className="relative h-2" aria-hidden="true">
            <span className="absolute inset-y-0 left-1/2 w-px bg-rule" />
            <span
              className={`absolute inset-y-0 ${i.points >= 0 ? "left-1/2 bg-accent" : "right-1/2 bg-accent/40"}`}
              style={{ width: `${(Math.abs(i.points) / maxIndustry) * 50}%` }}
            />
          </span>
          <span className="text-right tabular-nums text-ink">
            {signedPoints(i.points)}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-labelledby="attribution" className="space-y-5">
      <SectionTitle
        id="attribution"
        title={t(copy, "attr_title")}
        date={attr.as_of}
      >
        <p>{t(copy, "attr_note", { excluded: attr.excluded })}</p>
      </SectionTitle>
      <div className="space-y-2 text-[15px] leading-relaxed text-ink-soft">
        <p className="text-ink">
          {t(copy, summaryKey, {
            points: formatNumber(Math.abs(attr.change)),
            pct: signed(attr.change_pct),
          })}
        </p>
        <p>
          {t(copy, "attr_largest", {
            name: attr.largest.name,
            weight: formatPercent(attr.largest.weight),
            ret: signed(attr.largest.return),
            points: signedPoints(attr.largest.points),
          })}
        </p>
      </div>
      <p className="text-sm">
        <Term label={t(copy, "term_how")} tip={terms.attribution} icon="!" />
      </p>
      <More label={t(copy, "more")}>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <StockPoints
            title={t(copy, "attr_up_title")}
            rows={attr.up}
            covered={covered}
            copy={copy}
          />
          <StockPoints
            title={t(copy, "attr_down_title")}
            rows={attr.down}
            covered={covered}
            copy={copy}
          />
        </div>
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-ink">
            {t(copy, "attr_industry_title")}
          </h3>
          {industryRows([...top, ...bottom])}
          <details className="group">
            <summary className="cursor-pointer text-sm text-muted hover:text-ink">
              {t(copy, "attr_industry_all", { count: attr.industries.length })}
            </summary>
            <div className="mt-3">{industryRows(attr.industries)}</div>
          </details>
        </div>
        <div className="space-y-1 text-sm tabular-nums text-ink-soft">
          <p>
            {t(copy, "attr_breadth", {
              count: formatNumber(attr.count, 0),
              up: formatNumber(attr.advancers, 0),
              down: formatNumber(attr.decliners, 0),
            })}
          </p>
          <p>
            {t(copy, "attr_reconcile", {
              sum: signedPoints(attr.attributed),
              gap: formatOneDecimal(Math.abs(attr.residual)),
            })}
          </p>
        </div>
      </More>
    </section>
  );
}

function StockPoints({
  title,
  rows,
  covered,
  copy,
}: {
  title: string;
  rows: AttributionStock[];
  covered: Set<string>;
  copy: Copy;
}) {
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold text-ink">{title}</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-rule text-xs text-muted">
            <th scope="col" className="py-1.5 text-left font-normal">
              {t(copy, "table_name")}
            </th>
            <th scope="col" className="py-1.5 text-right font-normal">
              {t(copy, "attr_col_return")}
            </th>
            <th scope="col" className="py-1.5 text-right font-normal">
              {t(copy, "attr_col_points")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.code} className="border-b border-rule last:border-b-0">
              <td className="py-1.5">
                {covered.has(s.code) ? (
                  <Link
                    href={`/stock/${s.code}/`}
                    className="text-ink underline-offset-2 hover:underline"
                  >
                    {s.name}
                  </Link>
                ) : (
                  <span className="text-ink">{s.name}</span>
                )}
                <span className="ml-1.5 text-xs tabular-nums text-muted">
                  {s.code}
                </span>
              </td>
              <td className="py-1.5 text-right tabular-nums text-ink-soft">
                {signed(s.return)}
              </td>
              <td className="py-1.5 text-right font-medium tabular-nums text-ink">
                {signedPoints(s.points)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const hundredMillion = (v: number) => formatOneDecimal(v / 1e8);
const signedHundredMillion = (v: number) =>
  `${v > 0 ? "+" : v < 0 ? "-" : ""}${formatOneDecimal(Math.abs(v) / 1e8)}`;

function MarketValuationSection({
  mv,
  market,
  copy,
}: {
  mv: MarketValuation;
  market: MarketDoc;
  copy: Copy;
}) {
  const zoneLabel = (z: Zone) => t(copy, `percentile_${z}`);
  const metric = (key: "mv_pe" | "mv_pb", pos: ValuationPosition) => (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs text-muted">{t(copy, key)}</p>
          <p className="text-[34px] font-semibold leading-none tabular-nums tracking-tight text-ink">
            {formatNumber(pos.current)}
          </p>
        </div>
        <p className="pb-1 text-base font-semibold text-accent">
          {t(copy, `zone_full_${pos.zone}`)}
        </p>
      </div>
      <PercentileBar
        percentile={pos.percentile}
        lowBelow={market.low_below}
        highAbove={market.high_above}
        labels={{
          low: zoneLabel("low"),
          mid: zoneLabel("mid"),
          high: zoneLabel("high"),
        }}
      />
      <p className="text-[15px] text-ink-soft">
        {t(copy, "mv_position", {
          years: mv.years,
          percentile: formatPercent(pos.percentile),
          label: t(copy, `zone_full_${pos.zone}`),
        })}
      </p>
      <p className="text-xs tabular-nums text-muted">
        {t(copy, "mv_range", {
          years: mv.years,
          low: formatNumber(pos.low),
          high: formatNumber(pos.high),
          median: formatNumber(pos.median),
        })}
      </p>
    </div>
  );
  const fm = mv.full_market;
  return (
    <div className="space-y-6">
      <PanelHead
        title={t(copy, "mv_title")}
        tip={terms.market_valuation}
        date={mv.as_of}
        status={mv.pe?.status}
      >
        <p>
          {t(copy, "mv_scope", {
            years: mv.years,
            count: mv.count,
            share: formatPercent(mv.value_share),
          })}
        </p>
        <p>{t(copy, "mv_definition")}</p>
        {fm && (
          <p className="tabular-nums">
            {t(copy, "mv_full_market", {
              date: fm.latest.date,
              pe: formatNumber(fm.latest.pe),
              pb: formatNumber(fm.latest.pb),
              count: formatNumber(fm.latest.count, 0),
              count_pe: formatNumber(fm.latest.count_pe, 0),
              first: fm.first,
              days: fm.days,
            })}
          </p>
        )}
      </PanelHead>
      {mv.pe && mv.pe.windows.length > 0 && (
        <Tabs labels={mv.pe.windows.map((w) => t(copy, `win_${w.key}`))}>
          {mv.pe.windows.map((w) => (
            <div key={w.key} className="space-y-3">
              <p className="text-lg font-semibold leading-relaxed text-ink">
                {t(copy, "mv_window_lead", {
                  window: t(copy, `win_${w.key}`),
                  pe: formatOneDecimal(mv.pe!.current),
                  pct: formatPercent(w.percentile),
                })}
              </p>
              <RangeBar
                low={w.low}
                high={w.high}
                current={mv.pe!.current}
                text={{
                  low: `${formatOneDecimal(w.low)} 倍`,
                  high: `${formatOneDecimal(w.high)} 倍`,
                  current: `${formatOneDecimal(mv.pe!.current)} 倍`,
                }}
                labels={rangeLabels}
              />
              <p className="text-xs text-muted">
                {t(copy, "mv_window_basis", {
                  since: w.since,
                  count: formatNumber(w.count, 0),
                })}
              </p>
            </div>
          ))}
        </Tabs>
      )}
      <p className="flex flex-wrap items-center gap-x-3 text-sm">
        <Term label={t(copy, "mv_pe")} tip={terms.pe} />
        <Term label={t(copy, "term_percentile")} tip={terms.percentile} />
      </p>
      <More label={t(copy, "more")}>
        <div className="grid gap-8 sm:grid-cols-2">
          {mv.pe && metric("mv_pe", mv.pe)}
          {mv.pb && metric("mv_pb", mv.pb)}
        </div>
        {mv.pe && (
          <figure aria-label={t(copy, "mv_chart_aria", { years: mv.years })}>
            <IndexChart
              series={mv.pe.series.map((p) => ({
                date: p.date,
                close: p.value,
              }))}
              label={t(copy, "mv_chart_label")}
            />
          </figure>
        )}
      </More>
    </div>
  );
}

// NDC signal colours; the two-colour signals are drawn half and half like the NDC's own lights
const SIGNAL_FILL: Record<CycleSignal, string> = {
  紅: "#c62828",
  黃紅: "linear-gradient(90deg, #f2b600 50%, #c62828 50%)",
  綠: "#2e7d32",
  黃藍: "linear-gradient(90deg, #f2b600 50%, #1e5aa8 50%)",
  藍: "#1e5aa8",
};
const SIGNALS: CycleSignal[] = ["紅", "黃紅", "綠", "黃藍", "藍"];

function SignalDot({
  signal,
  size = 14,
}: {
  signal: CycleSignal;
  size?: number;
}) {
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full"
      style={{ width: size, height: size, background: SIGNAL_FILL[signal] }}
    />
  );
}

function signedPct(v: number | null): string {
  if (v === null) return "—";
  return `${v > 0 ? "+" : ""}${(v * 100).toFixed(2)}%`;
}

function CycleSection({ cycle, copy }: { cycle: CycleSummary; copy: Copy }) {
  const years = [...new Set(cycle.history.map((h) => h.month.slice(0, 4)))];
  return (
    <div className="space-y-5">
      <PanelHead
        title={t(copy, "cycle_title")}
        tip={terms.cycle_signal}
        date={cycle.month}
        status={cycle.status}
      >
        <p>{t(copy, "cycle_note", { first: cycle.first_month })}</p>
      </PanelHead>
      <div className="flex items-center gap-4">
        <SignalDot signal={cycle.signal} size={40} />
        <div>
          <p className="text-[28px] font-semibold leading-none text-ink">
            {cycle.signal}燈
            <span className="ml-3 text-lg font-normal tabular-nums text-ink-soft">
              {formatNumber(cycle.score, 0)} 分
            </span>
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            {t(copy, `cycle_meaning_${cycle.signal}`)}
          </p>
        </div>
      </div>
      <div className="space-y-1 text-[15px] leading-relaxed text-ink-soft">
        <p>
          {t(copy, "cycle_current", {
            month: cycle.month,
            signal: cycle.signal,
            score: formatNumber(cycle.score, 0),
          })}
          {cycle.streak > 1
            ? t(copy, "cycle_streak", {
                streak: cycle.streak,
                signal: cycle.signal,
              })
            : cycle.prev &&
              t(copy, "cycle_changed", {
                month: cycle.prev.month,
                signal: cycle.prev.signal,
                score: formatNumber(cycle.prev.score, 0),
              })}
        </p>
        <p className="text-sm">
          <Term label={t(copy, "cycle_title_term")} tip={terms.cycle_signal} />
        </p>
      </div>
      <More label={t(copy, "more")}>
        <div className="space-y-1 text-[15px] leading-relaxed text-ink-soft">
          {cycle.leading !== null && cycle.coincident !== null && (
            <p className="text-sm tabular-nums">
              {t(copy, "cycle_indices", {
                leading: formatNumber(cycle.leading),
                leading_mom: signedPct(cycle.leading_mom),
                coincident: formatNumber(cycle.coincident),
                coincident_mom: signedPct(cycle.coincident_mom),
              })}
            </p>
          )}
        </div>
        <figure className="space-y-2">
          <figcaption className="text-xs text-muted">
            {t(copy, "cycle_history", { count: cycle.history.length })}
          </figcaption>
          <div className="space-y-1">
            {years.map((y) => {
              const months = cycle.history.filter((h) => h.month.startsWith(y));
              return (
                <div
                  key={y}
                  className="grid grid-cols-[2.75rem_repeat(12,minmax(0,1fr))] items-center gap-1"
                >
                  <span className="text-[11px] tabular-nums text-muted">
                    {y}
                  </span>
                  {Array.from({ length: 12 }, (_, i) => {
                    const h = months.find(
                      (m) => Number(m.month.slice(5)) === i + 1,
                    );
                    return h ? (
                      <span
                        key={i}
                        title={`${h.month} ${h.signal}燈 ${h.score} 分`}
                        className="h-4 rounded-sm"
                        style={{ background: SIGNAL_FILL[h.signal] }}
                      >
                        <span className="sr-only">{`${h.month} ${h.signal}燈 ${h.score} 分`}</span>
                      </span>
                    ) : (
                      <span key={i} className="h-4" />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </figure>
        <div className="space-y-1.5">
          <p className="text-xs text-muted">{t(copy, "cycle_meaning_title")}</p>
          <ul className="grid gap-1 text-sm text-ink-soft sm:grid-cols-2">
            {SIGNALS.map((sig) => (
              <li key={sig} className="flex items-center gap-2">
                <SignalDot signal={sig} size={12} />
                <span className="w-9 shrink-0 text-ink">{sig}燈</span>
                <span>{t(copy, `cycle_meaning_${sig}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      </More>
    </div>
  );
}

function FlowsSection({ market, copy }: { market: MarketDoc; copy: Copy }) {
  const { margin, foreign, trust, futures } = market;
  return (
    <section aria-labelledby="flows" className="space-y-8">
      <SectionTitle
        id="flows"
        title={t(copy, "flows_title")}
        date={(margin ?? foreign)!.as_of}
      >
        <p>{t(copy, "flows_note")}</p>
        <p>{t(copy, "futures_note")}</p>
      </SectionTitle>
      <div className="grid gap-6 lg:grid-cols-2">
        {margin && <BalanceCard b={margin} kind="margin" />}
        {market.short && <BalanceCard b={market.short} kind="short" />}
      </div>
      {futures && <FuturesBlock futures={futures} copy={copy} />}
      <div className="grid gap-8 sm:grid-cols-2">
        {foreign && (
          <ForeignBlock
            foreign={foreign}
            copy={copy}
            title={t(copy, "foreign_title")}
            tip={terms.foreign_net}
          />
        )}
        {trust && (
          <ForeignBlock
            foreign={trust}
            copy={copy}
            title={t(copy, "trust_title")}
            tip={terms.trust_net}
          />
        )}
      </div>
    </section>
  );
}

function ForeignBlock({
  foreign,
  copy,
  title,
  tip,
}: {
  foreign: ForeignSummary;
  copy: Copy;
  title: string;
  tip: string;
}) {
  const max = Math.max(...foreign.series.map((p) => Math.abs(p.value)), 1);
  const rows: [string, number][] = [
    [t(copy, "foreign_today", { date: foreign.as_of }), foreign.net],
    ...foreign.sums.map((s): [string, number] => [
      t(copy, "foreign_sum", { days: s.days }),
      s.net,
    ]),
    [t(copy, "foreign_ytd"), foreign.ytd],
  ];
  // headline: the 20-day sum when available, else the longest sum
  const lead =
    foreign.sums.find((x) => x.days === 20) ??
    foreign.sums[foreign.sums.length - 1];
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-ink">
        <Term label={title} tip={tip} icon="!" />
      </h3>
      {lead && (
        <p className="text-lg font-semibold leading-relaxed text-ink">
          {t(copy, "mkt_lead_foreign", {
            who: title,
            days: lead.days,
            direction: t(copy, lead.net >= 0 ? "mkt_buy" : "mkt_sell"),
            amount: hundredMillion(Math.abs(lead.net)),
          })}
        </p>
      )}
      <More label={t(copy, "more")}>
        <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-3 border-b border-rule py-2 text-sm"
            >
              <dt className="text-muted">{label}</dt>
              <dd className="font-medium tabular-nums text-ink">
                {signedHundredMillion(value)} {t(copy, "margin_unit")}
              </dd>
            </div>
          ))}
        </dl>
        <figure className="space-y-2">
          <div
            className="relative flex h-28 items-stretch gap-px"
            role="img"
            aria-label={t(copy, "foreign_chart_aria", { days: foreign.days })}
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-1/2 h-px bg-rule"
            />
            {foreign.series.map((p) => (
              <span
                key={p.date}
                title={`${p.date} ${p.value > 0 ? "+" : ""}${formatOneDecimal(p.value)} 億元`}
                className="relative flex-1"
              >
                <span
                  className={`absolute inset-x-0 ${p.value >= 0 ? "bottom-1/2 bg-accent" : "top-1/2 bg-accent/40"}`}
                  style={{ height: `${(Math.abs(p.value) / max) * 50}%` }}
                />
              </span>
            ))}
          </div>
          <div className="flex justify-between text-[10px] tabular-nums text-muted">
            <span>{foreign.series[0]?.date}</span>
            <span>{foreign.series[foreign.series.length - 1]?.date}</span>
          </div>
          <figcaption className="text-sm text-ink-soft">
            {t(copy, "foreign_days", {
              days: foreign.days,
              buy: foreign.buy_days,
              sell: foreign.sell_days,
            })}
          </figcaption>
        </figure>
      </More>
    </div>
  );
}

function ThermometerSection({
  market,
  copy,
}: {
  market: MarketDoc;
  copy: Copy;
}) {
  const th = market.thermometer!;
  const max = Math.max(...th.histogram, 1);
  const zoneLabel = (z: Zone) => t(copy, `percentile_${z}`);
  return (
    <div className="space-y-5">
      <PanelHead
        title={t(copy, "market_thermo_title")}
        status={th.status}
        tip={terms.thermometer}
      >
        <p>{t(copy, "market_thermo_note")}</p>
      </PanelHead>
      <div className="flex items-end justify-between gap-4">
        <p className="text-[40px] font-semibold leading-none tabular-nums tracking-tight text-ink">
          {formatPercent(th.median)}
        </p>
        <p className="pb-1 text-base font-semibold text-accent">
          {t(copy, `zone_full_${th.zone}`)}
        </p>
      </div>
      <PercentileBar
        percentile={th.median}
        lowBelow={market.low_below}
        highAbove={market.high_above}
        labels={{
          low: zoneLabel("low"),
          mid: zoneLabel("mid"),
          high: zoneLabel("high"),
        }}
      />
      <p className="text-[15px] text-ink-soft">
        {t(copy, "market_thermo_summary", {
          count: th.count,
          median: formatPercent(th.median),
          label: t(copy, `zone_full_${th.zone}`),
        })}
      </p>
      <More label={t(copy, "more")}>
        <p className="text-sm tabular-nums text-ink-soft">
          {t(copy, "market_thermo_zones", th.zones)}
        </p>
        <figure className="space-y-2">
          <figcaption className="text-xs text-muted">
            {t(copy, "market_thermo_hist")}
          </figcaption>
          <div
            className="flex h-24 items-end gap-1"
            role="img"
            aria-label={th.histogram
              .map((n, i) => `${i * 10}–${(i + 1) * 10}%：${n}`)
              .join("，")}
          >
            {th.histogram.map((n, i) => {
              const mid = (i + 0.5) / th.histogram.length;
              // neutral tones: the outer zones are only darker, not colored good/bad
              const tone =
                mid < market.low_below || mid > market.high_above
                  ? "bg-accent/70"
                  : "bg-accent/35";
              return (
                <div
                  key={i}
                  className="flex flex-1 flex-col items-center justify-end gap-1"
                >
                  <span className="text-[10px] tabular-nums text-muted">
                    {n}
                  </span>
                  <div
                    className={`w-full ${tone}`}
                    style={{ height: `${(n / max) * 72}px` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[10px] tabular-nums text-muted">
            <span>0%</span>
            <span>50%</span>
            <span>100%</span>
          </div>
        </figure>
      </More>
    </div>
  );
}

function FuturesBlock({
  futures,
  copy,
}: {
  futures: NonNullable<MarketDoc["futures"]>;
  copy: Copy;
}) {
  const foreign = futures.investors.find((i) => i.key === "foreign");
  const max = Math.max(...futures.series.map((p) => Math.abs(p.value)), 1);
  const lots = (v: number) =>
    `${v > 0 ? "+" : v < 0 ? "-" : ""}${formatNumber(Math.abs(v), 0)}`;
  const side = (v: number) =>
    t(copy, v >= 0 ? "futures_long" : "futures_short");
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-ink">
        <Term
          label={t(copy, "futures_title")}
          tip={terms.futures_oi}
          icon="!"
        />
      </h3>
      <p className="text-xs tabular-nums text-muted">
        {t(copy, "flows_date", { date: futures.as_of })}
      </p>
      {foreign && (
        <p className="text-lg font-semibold leading-relaxed text-ink">
          {t(copy, "futures_lead", {
            net: formatNumber(Math.abs(foreign.net), 0),
            side: side(foreign.net),
            change: foreign.change_1d === null ? "—" : lots(foreign.change_1d),
          })}
        </p>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-rule text-xs text-muted">
            <th scope="col" className="py-1.5 text-left font-normal">
              {t(copy, "futures_col_who")}
            </th>
            <th scope="col" className="py-1.5 text-right font-normal">
              {t(copy, "futures_col_net")}
            </th>
            <th scope="col" className="py-1.5 text-right font-normal">
              {t(copy, "futures_col_1d")}
            </th>
            <th scope="col" className="py-1.5 text-right font-normal">
              {t(copy, "futures_col_recent", { days: futures.recent_days })}
            </th>
          </tr>
        </thead>
        <tbody>
          {futures.investors.map((i) => (
            <tr
              key={i.key}
              className="border-b border-rule tabular-nums last:border-b-0"
            >
              <th
                scope="row"
                className="py-1.5 text-left font-normal text-ink-soft"
              >
                {t(copy, `futures_${i.key}`)}
              </th>
              <td className="py-1.5 text-right font-medium text-ink">
                {lots(i.net)}
              </td>
              <td className="py-1.5 text-right text-ink-soft">
                {i.change_1d === null ? "—" : lots(i.change_1d)}
              </td>
              <td className="py-1.5 text-right text-ink-soft">
                {i.change_recent === null ? "—" : lots(i.change_recent)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <More label={t(copy, "more")}>
        <figure className="space-y-2">
          <figcaption className="text-xs text-muted">
            {t(copy, "futures_chart", { days: futures.series.length })}
          </figcaption>
          <div
            className="relative flex h-28 items-stretch gap-px"
            role="img"
            aria-label={t(copy, "futures_chart", {
              days: futures.series.length,
            })}
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-1/2 h-px bg-rule"
            />
            {futures.series.map((p) => (
              <span
                key={p.date}
                title={`${p.date} ${lots(p.value)}`}
                className="relative flex-1"
              >
                <span
                  className={`absolute inset-x-0 ${p.value >= 0 ? "bottom-1/2 bg-accent" : "top-1/2 bg-accent/40"}`}
                  style={{ height: `${(Math.abs(p.value) / max) * 50}%` }}
                />
              </span>
            ))}
          </div>
          <div className="flex justify-between text-[10px] tabular-nums text-muted">
            <span>{futures.series[0]?.date}</span>
            <span>{futures.series[futures.series.length - 1]?.date}</span>
          </div>
        </figure>
      </More>
    </div>
  );
}

function PeriodPanel({
  periods,
  market,
  copy,
}: {
  periods: NonNullable<MarketDoc["periods"]>;
  market: MarketDoc;
  copy: Copy;
}) {
  return (
    <div className="space-y-4">
      <PanelHead title={t(copy, "periods_title")} date={periods.as_of}>
        <StatusInfo status={periods.items[0]?.status} />
        <span className="block">
          {t(copy, "periods_basis_all", {
            since: periods.items[0]?.since ?? "",
            count: formatNumber(periods.items[0]?.count ?? 0, 0),
          })}
        </span>
      </PanelHead>
      <Tabs
        labels={periods.items.map((p) =>
          t(copy, "periods_tab", { days: p.days }),
        )}
      >
        {periods.items.map((p) => (
          <div key={p.days} className="space-y-4">
            <p className="flex flex-wrap items-center gap-2">
              <Change
                value={p.change}
                size="lg"
                text={formatPercent(Math.abs(p.change))}
              />
              {p.status && (
                <StatusBadge level={p.status.level} text={p.status.badge} />
              )}
            </p>
            <p className="text-[15px] font-medium leading-relaxed text-ink">
              {t(copy, p.change >= 0 ? "periods_up" : "periods_down", {
                days: p.days,
                pct: formatPercent(Math.abs(p.change)),
                years: periods.years,
                share: formatPercent(p.change >= 0 ? p.higher : p.lower),
              })}
            </p>
            <PercentileBar
              percentile={p.percentile}
              lowBelow={market.low_below}
              highAbove={market.high_above}
              labels={{
                low: t(copy, "percentile_low"),
                mid: t(copy, "percentile_mid"),
                high: t(copy, "percentile_high"),
              }}
            />
          </div>
        ))}
      </Tabs>
    </div>
  );
}

function DashboardPanel({ market, copy }: { market: MarketDoc; copy: Copy }) {
  const f = market.foreign;
  const f5 = f?.sums.find((x) => x.days === 5);
  const cal = market.calendar;
  const card = "space-y-1 rounded-xl border border-rule p-3";
  return (
    <div className="space-y-4">
      <PanelHead title={t(copy, "dash_title")} date={market.us[0]?.as_of}>
        <span className="block">{t(copy, "dash_note")}</span>
      </PanelHead>
      <div className="grid grid-cols-2 gap-3">
        {market.us.map((u) => (
          <div key={u.symbol} className={card}>
            <p className="text-xs text-muted">{u.name}</p>
            <p className="text-lg font-semibold tabular-nums text-ink">
              {formatNumber(u.close)}
            </p>
            <p className="flex items-center gap-1.5 text-xs text-muted">
              {t(copy, "dash_5d")}
              <Change
                value={u.change}
                text={formatPercent(Math.abs(u.change))}
              />
            </p>
          </div>
        ))}
        {market.vix && (
          <div className={card}>
            <p className="text-xs text-muted">
              <Term label={t(copy, "dash_vix")} tip={terms.us_vix} icon="!" />
            </p>
            <p className="text-lg font-semibold tabular-nums text-ink">
              {formatNumber(market.vix.close)}
              <Trend now={market.vix.close} prev={market.vix_position?.prev} />
            </p>
            <p className="text-xs tabular-nums text-ink-soft">
              {t(copy, "dash_5d")} {signed(market.vix.change)}
            </p>
          </div>
        )}
        {f && (
          <div className={card}>
            <p className="text-xs text-muted">
              <Term
                label={t(copy, "dash_foreign")}
                tip={terms.foreign_net}
                icon="!"
              />
            </p>
            <p className="text-lg font-semibold tabular-nums text-ink">
              {signedHundredMillion(f.net)} 億
            </p>
            <p className="text-xs tabular-nums text-ink-soft">
              {t(copy, "dash_foreign_day", { date: f.as_of })}
              {f5 &&
                `；${t(copy, "dash_foreign_5d")} ${signedHundredMillion(f5.net)} 億`}
            </p>
          </div>
        )}
      </div>
      <div className={card}>
        <p className="text-xs text-muted">
          {t(copy, "dash_calendar")}（
          {cal.week_start.slice(5).replace("-", "/")}–
          {cal.week_end.slice(5).replace("-", "/")}）
        </p>
        {cal.events.length ? (
          <ul className="space-y-1 text-sm text-ink">
            {cal.events.map((e) => (
              <li key={e.date + e.name}>
                週{e.weekday}（{e.date.slice(5).replace("-", "/")}）
                {e.time ? `${e.time} ` : ""}
                {e.name}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">
            {t(copy, "dash_calendar_none")}
            {cal.next &&
              ` ${t(copy, "dash_calendar_next", { date: cal.next.date, weekday: cal.next.weekday, name: cal.next.name })}`}
          </p>
        )}
      </div>
    </div>
  );
}

// One balance (margin in NTD, short in lots): level, 5-year position, and N-day changes ranked against
// past changes of the same length (spec 5.6). Status badges come from the pipeline.
function BalanceCard({
  b,
  kind,
}: {
  b: BalanceSummary;
  kind: "margin" | "short";
}) {
  const fmt = (v: number) =>
    kind === "margin"
      ? `${hundredMillion(v)} ${t(copy, "margin_unit")}`
      : `${formatNumber(v, 0)} ${t(copy, "lots_unit")}`;
  const signedFmt = (v: number) =>
    `${v > 0 ? "+" : v < 0 ? "-" : ""}${fmt(Math.abs(v))}`;
  return (
    <div className="min-w-0 space-y-4 rounded-xl bg-paper p-4">
      <PanelHead
        title={t(copy, kind === "margin" ? "margin_title" : "short_title")}
        tip={terms[kind === "margin" ? "margin" : "short"]}
        date={b.as_of}
        status={b.status}
      >
        <span className="block">
          {t(copy, kind === "margin" ? "margin_date_note" : "short_date_note")}
        </span>
      </PanelHead>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-display text-[28px] font-semibold tabular-nums text-ink">
          {fmt(b.balance)}
        </span>
        <Trend now={b.balance} prev={b.prev} />
      </p>
      <Tabs
        labels={b.periods.map((p) => t(copy, "periods_tab", { days: p.days }))}
      >
        {b.periods.map((p) => (
          <div key={p.days} className="space-y-2">
            <p className="flex flex-wrap items-center gap-2 text-[15px] font-medium tabular-nums text-ink">
              {signedFmt(p.change)}（{signed(p.pct)}）
              {p.status && (
                <StatusBadge level={p.status.level} text={p.status.badge} />
              )}
            </p>
            <p className="text-xs text-muted">
              {t(copy, "balance_period_line", {
                days: p.days,
                pct: formatPercent(p.percentile),
              })}
            </p>
          </div>
        ))}
      </Tabs>
      <RangeBar
        low={b.low}
        high={b.high}
        current={b.balance}
        text={{ low: fmt(b.low), high: fmt(b.high), current: fmt(b.balance) }}
        labels={rangeLabels}
      />
      <More label={t(copy, "more")}>
        <figure
          aria-label={t(
            copy,
            kind === "margin" ? "margin_chart_aria" : "short_chart_aria",
            { years: b.years },
          )}
        >
          <IndexChart
            series={b.series.map((p) => ({
              date: p.date,
              close:
                kind === "margin" ? Math.round(p.value / 1e6) / 100 : p.value,
            }))}
            label={t(
              copy,
              kind === "margin" ? "margin_chart_label" : "short_chart_label",
            )}
          />
        </figure>
      </More>
    </div>
  );
}

function ReportSection({ report }: { report: MarketReport }) {
  return (
    <section aria-labelledby="report" className="space-y-4">
      <SectionTitle
        id="report"
        title={t(copy, "report_title")}
        aside={t(copy, "report_generated", {
          time: report.generated_at.replace("T", " ").slice(5),
        })}
        date={report.as_of}
      >
        <span className="block">
          {t(
            copy,
            report.source === "ai"
              ? "report_source_ai"
              : "report_source_template",
          )}
        </span>
      </SectionTitle>
      {report.stale && (
        <p className="rounded-lg bg-paper px-3 py-2 text-sm text-ink-soft">
          {t(copy, "report_stale")}
        </p>
      )}
      <div className="space-y-4">
        {report.sections.map((sec) => (
          <div key={sec.key} className="space-y-1">
            <h3 className="text-sm font-semibold text-ink">{sec.title}</h3>
            {sec.text ? (
              <p className="text-[15px] leading-relaxed text-ink-soft">
                {sec.text}
              </p>
            ) : (
              <ul className="space-y-0.5 text-[15px] leading-relaxed text-ink-soft">
                {sec.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function EventsAheadSection({ events }: { events: MarketEvent[] }) {
  return (
    <section aria-labelledby="ahead" className="space-y-3">
      <SectionTitle id="ahead" title={t(copy, "ahead_title")}>
        <span className="block">{t(copy, "ahead_note")}</span>
      </SectionTitle>
      {events.length === 0 ? (
        <p className="text-ink-soft">{t(copy, "ahead_none")}</p>
      ) : (
        <ul className="divide-y divide-rule">
          {events.map((e) => (
            <li
              key={`${e.date}-${e.name}`}
              className="flex items-start gap-3 py-2.5 text-sm"
            >
              <span className="w-20 shrink-0 tabular-nums text-muted">
                {e.date.slice(5).replace("-", "/")}（{e.weekday}）
              </span>
              <span className="flex-1 text-ink">
                {e.code ? (
                  <Link href={`/stock/${e.code}/`} className="hover:text-brand">
                    {e.name}
                  </Link>
                ) : (
                  e.name
                )}
                {e.time && (
                  <span className="ml-1 text-xs text-muted">{e.time}</span>
                )}
              </span>
              {e.soon && (
                <StatusBadge level="mid" text={t(copy, "ahead_soon")} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
