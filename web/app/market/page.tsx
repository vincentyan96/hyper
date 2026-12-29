import type { Metadata } from "next";
import Link from "next/link";

import IndexChart from "@/components/IndexChartLazy";
import DateTile from "@/components/DateTile";
import Glance from "@/components/Glance";
import IndexHero from "@/components/IndexHero";
import IndexKlines from "@/components/IndexKlines";
import Collapsible from "@/components/Collapsible";
import Footnote from "@/components/Footnote";
import Info from "@/components/Info";
import GroupMap from "@/components/GroupMap";
import IndustryMap from "@/components/IndustryMap";
import IndustryPicks from "@/components/IndustryPicks";
import MarketCards from "@/components/MarketCards";
import StarNote, { BangIcon } from "@/components/StarNote";
import StatusBadge from "@/components/StatusBadge";
import More from "@/components/More";
import RangeBar from "@/components/RangeBar";
import Tabs from "@/components/Tabs";
import Term, { Label } from "@/components/Term";
import ModuleList from "@/components/ModuleList";
import {
  ReportDigest,
  WeekFacts,
  WeekStrip,
  signBar,
  signTone,
} from "@/components/MarketDigest";
import PercentileBar from "@/components/PercentileBar";
import { getContent, summary } from "@/lib/content";
import { SIGNAL_FILL, SIGNALS } from "@/lib/cycle";
import {
  getCopy,
  getGroups,
  getIndex,
  getIndexCandles,
  getMarket,
  t,
} from "@/lib/data";
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import { RANGES, type ClosePoint, type RangeKey } from "@/lib/indexRanges";
import Mood from "@/components/Mood";
import { DEFAULT_CARDS, marketMetrics, metricCard } from "@/lib/metrics/registry";
import { MODULES } from "@/lib/modules/registry";
import { mood } from "@/lib/status/moodRules";
import type {
  Attribution,
  AttributionStock,
  Copy,
  CycleSignal,
  CycleSummary,
  BalanceSummary,
  ForeignSummary,
  IndicatorStatus,
  MarketDoc,
  MarketEvent,
  MarketReport,
  MarketValuation,
  ValuationPosition,
  Zone,
} from "@/lib/types";

const copy = getCopy();
const content = getContent();

// TAIFEX daily closing VIX for the current month (we only link out until use is authorised)
const VIX_URL = "https://www.taifex.com.tw/cht/7/vixMinNew";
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

type Status = Pick<IndicatorStatus, "level" | "badge" | "rule" | "now">;

// 3. current state in the ⓘ: the badge and the sentence on where the number falls now
function Now({ status }: { status?: Status | null }) {
  if (!status) return null;
  return (
    <>
      <StatusBadge level={status.level} text={status.badge} />
      <span className="block">{status.now}</span>
    </>
  );
}

// ⓘ for one indicator in content/indicators.yaml; the status thresholds go under 看算法
function StatusInfo({
  k,
  status,
  date,
  now,
  children,
}: {
  k: string;
  status?: Status | null;
  date?: string | null;
  now?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <Info
      k={k}
      date={date}
      now={now ?? (status ? <Now status={status} /> : undefined)}
    >
      {status?.rule && <span className="block">{status.rule}</span>}
      {children}
    </Info>
  );
}

function PanelHead({
  k,
  title,
  date,
  status,
  now,
  mood: face,
  children,
}: {
  /** indicator key in content/indicators.yaml */
  k: string;
  /** defaults to the plain label with the term in brackets */
  title?: React.ReactNode;
  date?: string | null;
  status?: Status | null;
  now?: React.ReactNode;
  /** mood face reading beside the badge */
  mood?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold text-ink">
        {title ?? <Label k={k} />}
        {status && <StatusBadge level={status.level} text={status.badge} />}
        {face}
      </h3>
      <StatusInfo k={k} status={status} date={date} now={now}>
        {children}
      </StatusInfo>
    </div>
  );
}

const foldLabels = { more: content.labels.more, less: content.labels.less };

// An analysis module folded by default with a one-line summary (readability spec article 8.2)
function Fold({
  id,
  k,
  title,
  summary,
  preview,
  aside,
  addon,
  date,
  now,
  note,
  children,
}: {
  id: string;
  k: string;
  title: string;
  summary: string;
  preview?: React.ReactNode;
  aside?: string;
  addon?: React.ReactNode;
  date?: string | null;
  now?: React.ReactNode;
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Collapsible
      id={id}
      title={title}
      summary={summary}
      preview={preview}
      aside={aside}
      addon={addon}
      labels={foldLabels}
      info={
        <Info k={k} date={date} now={now}>
          {note}
        </Info>
      }
    >
      {children}
    </Collapsible>
  );
}

function moduleLabels() {
  return {
    edit: t(copy, "module_edit"),
    done: t(copy, "module_done"),
    reset: t(copy, "module_reset"),
    hint: t(copy, "module_hint"),
    tip: t(copy, "module_tip"),
    drag: t(copy, "module_drag"),
  };
}

// Registry order and titles; modules without data are left out.
function modules(
  page: "market" | "market-analysis",
  nodes: Record<string, React.ReactNode>,
) {
  return MODULES[page]
    .filter((m) => nodes[m.id])
    .map((m) => ({
      id: m.id,
      title:
        typeof copy.ui[m.title] === "string"
          ? t(copy, m.title)
          : content.indicators[m.title].label,
      node: nodes[m.id],
    }));
}

function PositionSection({ market }: { market: MarketDoc }) {
  const pe = market.valuation?.pe?.status;
  const thermo = market.thermometer?.status;
  // tabs without data are left out (spec 0: missing data is hidden)
  const tabs: [string, React.ReactNode][] = [
    [
      t(copy, "tab_valuation"),
      market.valuation && (
        <MarketValuationSection
          mv={market.valuation}
          market={market}
          copy={copy}
        />
      ),
    ],
    [
      t(copy, "tab_thermo"),
      market.thermometer && <ThermometerSection market={market} copy={copy} />,
    ],
    [
      t(copy, "tab_cycle"),
      market.cycle && <CycleSection cycle={market.cycle} copy={copy} />,
    ],
    [t(copy, "tab_vix"), <VixPanel key="vix" market={market} />],
  ];
  const shown = tabs.filter(([, node]) => node);
  return (
    <Fold
      id="position"
      k="position"
      title={t(copy, "mkt_position_title")}
      summary={summary("position", {
        pe: pe?.badge ?? "—",
        thermo: thermo?.badge ?? "—",
        signal: market.cycle?.signal ?? "—",
      })}
      preview={
        <Glance
          items={[
            market.valuation?.pe && {
              label: t(copy, "glance_pe"),
              value: `${formatOneDecimal(market.valuation.pe.current)} 倍`,
              sub: pe?.badge,
            },
            market.thermometer && {
              label: t(copy, "tab_thermo"),
              value: formatPercent(market.thermometer.median),
              sub: thermo?.badge,
            },
            market.cycle && {
              label: t(copy, "tab_cycle"),
              value: (
                <>
                  <span
                    aria-hidden="true"
                    className="mr-1.5 inline-block size-3 rounded-full"
                    style={{ background: SIGNAL_FILL[market.cycle.signal] }}
                  />
                  {market.cycle.signal}
                </>
              ),
              sub: t(copy, "glance_cycle_score", { score: market.cycle.score }),
            },
          ]}
        />
      }
    >
      <Tabs labels={shown.map(([label]) => label)}>
        {shown.map(([label, node]) => (
          <div key={label}>{node}</div>
        ))}
      </Tabs>
    </Fold>
  );
}

function VixPanel({ market }: { market: MarketDoc }) {
  return (
        <div className="space-y-3">
          {market.vix && (
            <>
              <PanelHead
                k="us_vix"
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
                <Mood level={mood("us_vix", market.vix.close)} />
              </p>
            </>
          )}
          <p className="flex items-center gap-1.5">
            <a
              href={VIX_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-ink underline underline-offset-2 hover:text-brand"
            >
              {t(copy, "vix_link")}
              <span aria-hidden="true"> ↗</span>
            </a>
            <StarNote label={t(copy, "calc_note_label")}>
              <span className="block">{t(copy, "vix_pending")}</span>
              <span className="block">{t(copy, "vix_link_note")}</span>
            </StarNote>
          </p>
        </div>
  );
}

function IndustryMapSection({ market }: { market: MarketDoc }) {
  const map = market.industry_map!;
  const im = content.industry_map;
  const zones = map.industries.filter((i) => i.valuation_zone);
  return (
    <Fold
      id="industry-map"
      k="industry_map"
      title={im.title}
      date={map.as_of}
      summary={summary("industry_map", {
        high: zones.filter((i) => i.valuation_zone === "high").length,
        low: zones.filter((i) => i.valuation_zone === "low").length,
      })}
      preview={
        <Glance
          items={(["low", "mid", "high"] as const).map((z) => ({
            label: t(copy, `percentile_${z}`),
            value: t(copy, "glance_industries", { count: zones.filter((i) => i.valuation_zone === z).length }),
            tone: { low: "text-status-low", mid: "text-status-mid", high: "text-status-high" }[z],
          }))}
        />
      }
    >
      <GroupMap
        groups={getGroups().groups}
        text={{
          title: t(copy, "group_map_title"),
          note: t(copy, "group_map_note"),
          times: t(copy, "group_unit_times"),
          tile_note: t(copy, "group_tile_note"),
          disclaimer: copy.disclaimer,
          filter_label: t(copy, "group_filter_label"),
          all: t(copy, "group_filter_all"),
          more: t(copy, "group_more_tiles"),
          less: t(copy, "group_show_less"),
          about: t(copy, "group_about"),
          kinds: {
            official: t(copy, "group_kind_official"),
            ai: t(copy, "group_kind_ai"),
            tag: t(copy, "group_kind_tag"),
          },
        }}
      />
    </Fold>
  );
}

// The index over its chart, then the year in three numbers
function MarketHero({ market }: { market: MarketDoc }) {
  const idx = market.index;
  const notes = (
    <StarNote key="notes" label={t(copy, "calc_note_label")}>
      <Link href="/glossary/" className="block text-sm text-brand underline-offset-4 hover:underline">
        {content.glossary_page.nav}
      </Link>
      <Link href="/market/guide/" className="block text-sm text-brand underline-offset-4 hover:underline">
        {t(copy, "guide_title")}
      </Link>
    </StarNote>
  );
  if (!idx) return <div className="flex justify-end">{notes}</div>;
  const candles = getIndexCandles("TAIEX");
  const words = (prefix: string) =>
    Object.fromEntries(RANGES.map((r) => [r.key, t(copy, `${prefix}_${r.key}`)])) as Record<RangeKey, string>;
  return (
      <IndexHero
        name={t(copy, "snapshot_index")}
        close={idx.close}
        change={idx.change}
        pct={idx.change_pct}
        date={idx.as_of}
        daily={(candles ?? []).slice(-251).map((c): ClosePoint => [c.date, c.close])}
        weekly={idx.series.map((p): ClosePoint => [p.date, p.close])}
        text={{
          ranges: words("hero_range"),
          since: words("hero_since"),
          aria: t(copy, "hero_aria"),
          close: t(copy, "hero_close"),
          pick: t(copy, "hero_pick"),
        }}
        stats={[
          ...(idx.ytd === null ? [] : [{ label: t(copy, "hero_ytd"), value: signed(idx.ytd), tone: signTone(idx.ytd) }]),
          { label: t(copy, "hero_high"), value: formatNumber(idx.high_52w, 0) },
          { label: t(copy, "hero_low"), value: formatNumber(idx.low_52w, 0) },
        ]}
        link={
          <Link key="link" href="/market/index/" aria-label={t(copy, "index_link")} className="inline-flex min-h-9 items-center text-[15px] text-brand hover:underline">
            {t(copy, "hero_link")} ›
          </Link>
        }
        aside={notes}
      />
  );
}

export default function MarketPage() {
  const market = getMarket();
  return (
    <article className="market-page space-y-5">
      <header className="page-hero">
        <MarketHero market={market} />
      </header>
      <Tabs labels={[t(copy, "view_summary"), t(copy, "view_analysis")]}>
        <div className="space-y-3">
          <SummaryCards market={market} />
          <ModuleList
            page="market"
            items={modules("market", {
              report: market.report && (
                <ReportSection report={market.report} market={market} />
              ),
              ahead: <EventsAheadSection events={market.events_3m} />,
              week: market.week && <EventsSection market={market} />,
            })}
            labels={moduleLabels()}
          />
        </div>
        <AnalysisView market={market} />
      </Tabs>
      <Footnote label={t(copy, "disclaimer_label")}>
        <p>{copy.disclaimer}</p>
      </Footnote>
    </article>
  );
}

// 看分析 (Vincent 2026-12-15, M4/M9/M10): the reader's own sets of three cards on top (修改產業資訊),
// then every analysis module in one list, laid out like 看重點.
function AnalysisView({ market }: { market: MarketDoc }) {
  const map = market.industry_map;
  const tiles = [
    ...(map?.industries ?? []).map((i) => ({ ...i, key: i.industry })),
    ...(map?.themes ?? []),
  ].map((i) => ({
    key: i.key,
    name: i.industry,
    change: i.change,
    valuation_median: i.valuation_median,
    valuation_zone: i.valuation_zone,
    revenue_yoy_median: i.revenue_yoy_median,
  }));
  const leader = (s: AttributionStock | undefined) => (s ? { name: s.name, points: s.points, return: s.return } : null);
  const keys = Object.keys(copy.ui).filter((k) => /^(picks_|pm_|pt_|percentile_)/.test(k));
  return (
    <div className="space-y-3">
      <IndustryPicks
        data={{
          tiles,
          leaders: { top: leader(market.attribution?.up[0]), bottom: leader(market.attribution?.down[0]) },
          flows: {
            foreign: market.foreign?.net ?? null,
            trust: market.trust?.net ?? null,
            dealer: market.dealer?.net ?? null,
          },
        }}
        text={{
          ...Object.fromEntries(keys.map((k) => [k, t(copy, k)])),
          card_points_unit: t(copy, "card_points_unit"),
          margin_unit: t(copy, "margin_unit"),
        }}
      />
      <ModuleList
        page="market-analysis"
        items={modules("market-analysis", {
          move: <MoveSection market={market} />,
          attribution: market.attribution && (
            <AttributionSection attr={market.attribution} copy={copy} />
          ),
          position: <PositionSection market={market} />,
          flows: (market.margin || market.foreign || market.short || market.futures) && (
            <FlowsSection market={market} copy={copy} />
          ),
          industry_map: market.industry_map && <IndustryMapSection market={market} />,
          industry_track: market.industry_map && <IndustryTrackSection market={market} />,
        })}
        labels={moduleLabels()}
      />
    </div>
  );
}

// The official-industry map of covered stocks, shown at the top of 產業追蹤.
function CoveredIndustryMap({ market }: { market: MarketDoc }) {
  const map = market.industry_map!;
  const im = content.industry_map;
  const pct = (v: number) => formatPercent(v);
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-ink">
        {t(copy, "group_covered_title")}
      </h3>
      <IndustryMap
        map={map}
        text={{
          ...im,
          legend: Object.fromEntries(
            Object.entries(im.legend).map(([mode, items]) => [
              mode,
              items.map((it) => ({
                ...it,
                text: it.text
                  .replace("{low}", pct(market.low_below))
                  .replace("{high}", pct(market.high_above)),
              })),
            ]),
          ),
          about: t(copy, "group_about"),
          tile_note: t(copy, "industry_tile_note"),
          disclaimer: copy.disclaimer,
        }}
      />
    </div>
  );
}

// 產業追蹤: the official-industry tiles of covered stocks (day change, valuation, revenue)
function IndustryTrackSection({ market }: { market: MarketDoc }) {
  const map = market.industry_map!;
  const moves = map.industries
    .filter((i): i is typeof i & { change: number } => i.change !== null)
    .sort((a, b) => b.change - a.change);
  const [best, worst] = [moves[0], moves[moves.length - 1]];
  return (
    <Fold
      id="industry-track"
      k="industry_track"
      title={content.indicators.industry_track.term ?? content.indicators.industry_track.label}
      summary={summary("industry_track", {
        industries: map.industries.length,
        count: map.industries.reduce((n, i) => n + i.count, 0),
      })}
      preview={
        moves.length > 1 && (
          <Glance
            items={[
              { label: best.industry, value: signed(best.change), sub: t(copy, "glance_best"), tone: signTone(best.change) },
              { label: worst.industry, value: signed(worst.change), sub: t(copy, "glance_worst"), tone: signTone(worst.change) },
              {
                label: t(copy, "glance_rising"),
                value: `${moves.filter((i) => i.change > 0).length} / ${moves.length}`,
                sub: t(copy, "glance_rising_unit"),
              },
            ]}
          />
        )
      }
    >
      <CoveredIndustryMap market={market} />
    </Fold>
  );
}

// Summary tab header: three cards the reader can swap for other indicators
function SummaryCards({ market }: { market: MarketDoc }) {
  const words = content.mood;
  return (
    <MarketCards
      options={marketMetrics(market, (k, v) => t(copy, k, v))
        .map((d) => metricCard(d, market))
        .filter((c) => c !== null)}
      defaults={[...DEFAULT_CARDS]}
      moods={{ green: words.green.word, yellow: words.yellow.word, red: words.red.word }}
      text={{
        change: t(copy, "cards_change"),
        pick_title: t(copy, "cards_pick_title"),
        close: t(copy, "cards_close"),
        reset: t(copy, "cards_reset"),
        current: t(copy, "cards_current"),
      }}
      groups={{
        events: t(copy, "group_events"),
        trend: t(copy, "analysis_tab_trend"),
        position: t(copy, "analysis_tab_position"),
      }}
    />
  );
}

function EventsSection({ market }: { market: MarketDoc }) {
  return (
    <Fold
      id="events"
      k="week"
      title={t(copy, "events_title")}
      summary={
        market.events.length
          ? summary("week", { count: market.events.length })
          : t(copy, "events_none")
      }
      preview={<WeekStrip market={market} />}
      note={<span className="block">{t(copy, "events_note")}</span>}
    >
      <WeekFacts market={market} />
    </Fold>
  );
}

function MoveSection({ market }: { market: MarketDoc }) {
  const p5 = market.periods?.items.find((p) => p.days === 5);
  return (
    <Fold
      id="move"
      k="move"
      title={t(copy, "move_title")}
      summary={
        p5
          ? summary("move", {
              change: signed(p5.change),
              badge: p5.status?.badge ?? "",
            })
          : t(copy, "move_title")
      }
      preview={
        <Glance
          items={[5, 20, 60].map((days) => {
            const p = market.periods?.items.find((x) => x.days === days);
            return p && { label: t(copy, "glance_days", { days }), value: signed(p.change), sub: p.status?.badge, tone: signTone(p.change) };
          })}
        />
      }
    >
      <IndexKlines market={market} copy={copy} />
      <div className="border-t border-rule pt-5">
        <DashboardPanel market={market} copy={copy} />
      </div>
    </Fold>
  );
}

function signedPoints(points: number): string {
  return `${points > 0 ? "+" : points < 0 ? "-" : ""}${formatOneDecimal(Math.abs(points))}`;
}

function AttributionSection({ attr, copy }: { attr: Attribution; copy: Copy }) {
  const covered = new Set(getIndex().map((s) => s.code));
  // the stock that moved the index the most today, either way
  const mover = [...attr.up, ...attr.down].reduce(
    (a, b) => (Math.abs(b.points) > Math.abs(a.points) ? b : a),
    attr.largest,
  );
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
              className={`absolute inset-y-0 rounded-full ${i.points >= 0 ? "left-1/2" : "right-1/2"} ${signBar(i.points)}`}
              style={{ width: `${(Math.abs(i.points) / maxIndustry) * 50}%` }}
            />
          </span>
          <span
            className={`text-right font-semibold tabular-nums ${signTone(i.points)}`}
          >
            {signedPoints(i.points)}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <Fold
      id="attribution"
      k="attribution"
      title={t(copy, "attr_title")}
      date={attr.as_of}
      summary={summary("attribution", {
        change: signedPoints(attr.change),
        name: mover.name,
        points: signedPoints(mover.points),
      })}
      preview={
        <Glance
          items={[
            attr.up[0] && { label: t(copy, "attr_top_up"), value: signedPoints(attr.up[0].points), sub: attr.up[0].name, tone: signTone(attr.up[0].points) },
            attr.down[0] && { label: t(copy, "attr_top_down"), value: signedPoints(attr.down[0].points), sub: attr.down[0].name, tone: signTone(attr.down[0].points) },
            { label: t(copy, "glance_rising_stocks"), value: formatNumber(attr.advancers, 0), sub: t(copy, "attr_breadth_down", { n: formatNumber(attr.decliners, 0) }) },
          ]}
        />
      }
      note={
        <>
          <span className="block">
            {t(copy, "attr_note", { excluded: attr.excluded })}
          </span>
          <span className="block">
            {t(copy, "attr_breadth", {
              count: formatNumber(attr.count, 0),
              up: formatNumber(attr.advancers, 0),
              down: formatNumber(attr.decliners, 0),
            })}
          </span>
          <span className="block">
            {t(copy, "attr_reconcile", {
              sum: signedPoints(attr.attributed),
              gap: formatOneDecimal(Math.abs(attr.residual)),
            })}
          </span>
        </>
      }
    >
      <div className="space-y-1">
        <p className="text-xs text-muted">{t(copy, "attr_day")}</p>
        <p
          className={`flex flex-wrap items-baseline gap-x-3 font-display font-semibold tabular-nums tracking-tight ${signTone(attr.change)}`}
        >
          <span className="text-[32px] leading-none">
            {signedPoints(attr.change)}
            <span className="ml-1 text-base font-medium">{t(copy, "attr_points_unit")}</span>
          </span>
          <span className="text-lg">{signed(attr.change_pct)}</span>
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <MoverCard
          label={t(copy, "attr_top_up")}
          row={attr.up[0]}
          covered={covered}
        />
        <MoverCard
          label={t(copy, "attr_top_down")}
          row={attr.down[0]}
          covered={covered}
        />
      </div>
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
        <BreadthBar up={attr.advancers} down={attr.decliners} count={attr.count} />
      </More>
    </Fold>
  );
}

// The stock that added (or took away) the most points, as one large number
function MoverCard({
  label,
  row,
  covered,
}: {
  label: string;
  row: AttributionStock | undefined;
  covered: Set<string>;
}) {
  if (!row) return null;
  const name = covered.has(row.code) ? (
    <Link href={`/stock/${row.code}/`} className="hover:underline">
      {row.name}
    </Link>
  ) : (
    row.name
  );
  return (
    <div className="min-w-0 space-y-0.5 rounded-xl bg-paper p-3">
      <p className="truncate text-xs text-muted">{label}</p>
      <p className="truncate text-sm font-semibold text-ink">
        {name}
        <span className="ml-1 text-xs font-normal tabular-nums text-muted">{row.code}</span>
      </p>
      <p className={`font-display text-xl font-semibold tabular-nums ${signTone(row.points)}`}>
        {signedPoints(row.points)}
      </p>
      <p className={`text-xs tabular-nums ${signTone(row.return)}`}>
        {t(copy, "attr_col_return")} {signed(row.return)}
      </p>
    </div>
  );
}

// Advancers against decliners among the stocks in the calculation, as one split bar
function BreadthBar({
  up,
  down,
  count,
}: {
  up: number;
  down: number;
  count: number;
}) {
  if (!count) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-ink">
        {t(copy, "attr_breadth_title")}
      </h3>
      <div
        aria-hidden="true"
        className="flex h-2.5 overflow-hidden rounded-full bg-rule"
      >
        <span className="bg-price-up" style={{ width: `${(up / count) * 100}%` }} />
        <span className="ml-auto bg-price-down" style={{ width: `${(down / count) * 100}%` }} />
      </div>
      <p className="flex justify-between text-sm tabular-nums">
        <span className="text-price-up">
          {t(copy, "attr_breadth_up", { n: formatNumber(up, 0) })}
        </span>
        <span className="text-price-down">
          {t(copy, "attr_breadth_down", { n: formatNumber(down, 0) })}
        </span>
      </p>
    </div>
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
              <td className={`py-1.5 text-right tabular-nums ${signTone(s.return)}`}>
                {signed(s.return)}
              </td>
              <td
                className={`py-1.5 text-right font-semibold tabular-nums ${signTone(s.points)}`}
              >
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
  // one metric in 看更多: the term in large type (its plain description behind the !), the number,
  // the 5-year position bar and range, and its history with the current point marked
  const metric = (key: "mv_pe" | "mv_pb", pos: ValuationPosition) => {
    const ind = key === "mv_pe" ? "market_pe" : "market_pb";
    const entry = content.indicators[ind];
    return (
      <div className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-lg font-semibold text-ink">
              {entry.term ?? entry.label}
              <StarNote label={entry.label} icon={<BangIcon />} align="left">
                <span className="block">{entry.label}</span>
              </StarNote>
            </p>
            <p className="flex items-baseline gap-2 text-[34px] font-semibold leading-none tabular-nums tracking-tight text-ink">
              {formatNumber(pos.current)}
              <Mood level={mood(ind, pos.percentile)} />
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
        <p className="text-xs tabular-nums text-muted">
          {t(copy, "mv_range", {
            years: mv.years,
            low: formatNumber(pos.low),
            high: formatNumber(pos.high),
            median: formatNumber(pos.median),
          })}
        </p>
        {pos.series.length > 1 && (
          <figure
            aria-label={t(copy, key === "mv_pe" ? "mv_chart_aria" : "mv_pb_chart_aria", {
              years: mv.years,
            })}
          >
            <IndexChart
              series={pos.series.map((p) => ({ date: p.date, close: p.value }))}
              label={t(copy, key === "mv_pe" ? "mv_chart_label" : "mv_pb_chart_label")}
              marker={{
                text: t(copy, `mv_marker_${pos.zone}`),
                aria: t(copy, "mv_marker_aria", {
                  value: formatNumber(pos.current),
                }),
              }}
            />
          </figure>
        )}
      </div>
    );
  };
  const fm = mv.full_market;
  return (
    <div className="space-y-6">
      <PanelHead
        k="market_pe"
        title={t(copy, "mv_title")}
        date={mv.as_of}
        status={mv.pe?.status}
        mood={mv.pe && <Mood level={mood("market_pe", mv.pe.percentile)} />}
      >
        <p>
          {t(copy, "mv_scope", {
            years: mv.years,
            count: mv.count,
            share: formatPercent(mv.value_share),
          })}
        </p>
        <p>{t(copy, "mv_definition")}</p>
        <p>{t(copy, "mood_note")}</p>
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
      {mv.pe && (
        <p className="flex items-baseline gap-3">
          <span className="text-lg font-semibold text-ink">{t(copy, "mv_headline")}</span>
          <span className="font-display text-[44px] font-semibold leading-none tabular-nums tracking-tight text-ink">
            {formatOneDecimal(mv.pe.current)}
          </span>
        </p>
      )}
      {mv.pe && mv.pe.windows.length > 0 && (
        <Tabs
          labels={mv.pe.windows.map((w) => t(copy, `win_${w.key}`))}
          // the longest window first: the same period as the status badge above
          initial={mv.pe.windows.length - 1}
        >
          {mv.pe.windows.map((w) => (
            <p key={w.key} className="text-lg font-semibold leading-relaxed text-ink">
              {t(copy, "mv_window_lead", {
                window: t(copy, `win_${w.key}`),
                pct: formatPercent(w.percentile),
              })}
            </p>
          ))}
        </Tabs>
      )}
      <p className="flex flex-wrap items-center gap-x-3 text-sm">
        <Term k="market_pe" />
        <Term k="percentile" />
      </p>
      <More label={t(copy, "more")}>
        <div className="grid gap-8 sm:grid-cols-2">
          {mv.pe && metric("mv_pe", mv.pe)}
          {mv.pb && metric("mv_pb", mv.pb)}
        </div>
      </More>
    </div>
  );
}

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
        k="cycle_signal"
        title={t(copy, "cycle_title")}
        date={cycle.month}
        now={
          <span className="block">
            {t(copy, "cycle_current", {
              month: cycle.month,
              signal: cycle.signal,
              score: formatNumber(cycle.score, 0),
            })}
          </span>
        }
      >
        <p>{t(copy, "cycle_note", { first: cycle.first_month })}</p>
      </PanelHead>
      <div className="flex items-center gap-4">
        <SignalDot signal={cycle.signal} size={40} />
        <div>
          <p className="mb-1.5">
            <span className="rounded-full border border-rule px-2 py-0.5 text-xs font-medium text-ink-soft">
              {content.cycle.official}
            </span>
          </p>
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
      </div>
      <div className="space-y-1.5 rounded-xl bg-paper p-3">
        <p className="text-xs text-muted">{content.cycle.legend_title}</p>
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
      <More label={t(copy, "more")}>
        <div className="space-y-1 text-[15px] leading-relaxed text-ink-soft">
          {cycle.leading !== null && cycle.coincident !== null && (
            <p className="flex items-center justify-between gap-3 text-sm font-medium text-ink">
              <Label k="leading_index" />
              <Info
                k="leading_index"
                date={cycle.month}
                now={
                  <span className="block">
                    {summary("leading", {
                      direction: summary(
                        (cycle.leading_mom ?? 0) > 0
                          ? "up"
                          : (cycle.leading_mom ?? 0) < 0
                            ? "down"
                            : "flat",
                      ),
                      pct: signedPct(cycle.leading_mom),
                    })}
                  </span>
                }
              />
            </p>
          )}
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
                  <span className="text-xs tabular-nums text-muted">{y}</span>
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
      </More>
    </div>
  );
}

function FlowsSection({ market, copy }: { market: MarketDoc; copy: Copy }) {
  const { margin, foreign, trust, futures } = market;
  const dealer = market.dealer;
  const marginBadge = margin?.status?.badge ?? "—";
  return (
    <Fold
      id="flows"
      k="flows"
      title={t(copy, "flows_title")}
      date={(margin ?? foreign ?? market.short ?? futures)!.as_of}
      summary={
        foreign
          ? summary("flows", {
              margin: marginBadge,
              direction: summary(foreign.net >= 0 ? "buy" : "sell"),
              amount: hundredMillion(Math.abs(foreign.net)),
            })
          : summary("flows_margin_only", { margin: marginBadge })
      }
      preview={
        <Glance
          items={([["digest_foreign", foreign], ["digest_trust", trust], ["digest_dealer", dealer]] as const).map(
            ([key, flow]) =>
              flow && {
                label: t(copy, key),
                value: `${flow.net > 0 ? "+" : ""}${formatOneDecimal(flow.net / 1e8)}`,
                sub: t(copy, "glance_net_unit"),
                tone: signTone(flow.net),
              },
          )}
        />
      }
      note={
        <>
          <span className="block">{t(copy, "flows_table_note")}</span>
          <span className="block">{t(copy, "flows_note")}</span>
          <span className="block">{t(copy, "futures_note")}</span>
          <span className="block">{t(copy, "mood_note")}</span>
        </>
      }
    >
      <FlowTable market={market} />
      <More label={t(copy, "flows_table_details")}>
        <div className="-mx-4 -my-4 divide-y divide-rule">
          {margin && <BalanceCard b={margin} kind="margin" />}
          {market.short && <BalanceCard b={market.short} kind="short" />}
          {futures && <FuturesBlock futures={futures} copy={copy} />}
          {foreign && <NetCard flow={foreign} copy={copy} k="foreign_net" />}
          {trust && <NetCard flow={trust} copy={copy} k="trust_net" />}
          {dealer && <NetCard flow={dealer} copy={copy} k="dealer_net" />}
        </div>
      </More>
    </Fold>
  );
}

interface FlowRow {
  key: string;
  name: string;
  face: ReturnType<typeof mood> | null;
  latest: string;
  latestTone: string;
  unit: string;
  /** by period length: the change (balances, open interest) or the total (net buy) */
  periods: Map<number, { value: string; tone: string; percentile: number | null }>;
}

// 資金部位調控 at a glance: every flow in one table, one period picked for all rows
// (Vincent 2026-12-17: denser, no wasted space). The per-indicator cards stay under 看各項明細.
function FlowTable({ market }: { market: MarketDoc }) {
  const { margin, short, futures, foreign, trust, dealer } = market;
  const lots = (v: number) => formatNumber(Math.abs(v), 0);
  const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "-" : "");
  const rows: FlowRow[] = [];
  for (const [kind, b] of [["margin", margin], ["short", short]] as const) {
    if (!b) continue;
    const big = kind === "margin";
    rows.push({
      key: kind,
      name: t(copy, `flows_row_${kind}`),
      face: mood(kind, b.percentile),
      latest: big ? hundredMillion(b.balance) : lots(b.balance),
      latestTone: "text-ink",
      unit: t(copy, big ? "flows_unit_yi" : "lots_unit"),
      periods: new Map(
        b.periods.map((p) => [
          p.days,
          { value: `${sign(p.change)}${big ? formatOneDecimal(Math.abs(p.change) / 1e8) : lots(p.change)}`, tone: signTone(p.change), percentile: p.percentile },
        ]),
      ),
    });
  }
  const fut = futures?.investors.find((i) => i.key === "foreign");
  if (futures && fut)
    rows.push({
      key: "futures",
      name: t(copy, "flows_row_futures"),
      face: mood("futures_oi", fut.net),
      latest: `${sign(fut.net)}${lots(fut.net)}`,
      latestTone: signTone(fut.net),
      unit: t(copy, "futures_unit"),
      periods: new Map((futures.periods ?? []).map((p) => [p.days, { value: `${sign(p.change)}${lots(p.change)}`, tone: signTone(p.change), percentile: null }])),
    });
  for (const [k, f] of [["foreign_net", foreign], ["trust_net", trust], ["dealer_net", dealer]] as const) {
    if (!f) continue;
    rows.push({
      key: k,
      name: t(copy, `flows_row_${k}`),
      face: mood(k, f.net),
      latest: signedHundredMillion(f.net),
      latestTone: signTone(f.net),
      unit: t(copy, "flows_unit_yi"),
      periods: new Map((f.periods ?? []).map((p) => [p.days, { value: signedHundredMillion(p.net), tone: signTone(p.net), percentile: p.percentile }])),
    });
  }
  const days = [...new Set(rows.flatMap((r) => [...r.periods.keys()]))].sort((a, b) => a - b);
  if (!rows.length || !days.length) return null;
  return (
    <div className="space-y-2">
      <Tabs labels={days.map((d) => t(copy, "periods_tab", { days: d }))}>
        {days.map((d) => (
          <table key={d} className="w-full table-fixed text-sm">
            <thead>
              <tr className="border-b border-rule text-[11px] text-muted">
                <th scope="col" className="w-[28%] pb-1.5 text-left font-normal">{t(copy, "flows_table_item")}</th>
                <th scope="col" className="pb-1.5 text-right font-normal">{t(copy, "flows_table_latest")}</th>
                <th scope="col" className="pb-1.5 text-right font-normal">{t(copy, "periods_tab", { days: d })}</th>
                <th scope="col" className="w-[22%] pb-1.5 pl-2 text-right font-normal">{t(copy, "flows_table_position")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const p = r.periods.get(d);
                return (
                  <tr key={r.key} className="border-b border-rule/60 last:border-b-0">
                    <th scope="row" className="py-2 pr-1 text-left font-medium text-ink">
                      <span className="flex items-center gap-1">
                        <span className="truncate">{r.name}</span>
                        {r.face && <Mood level={r.face} compact />}
                      </span>
                    </th>
                    <td className={`whitespace-nowrap py-2 text-right tabular-nums ${r.latestTone}`}>
                      {r.latest}
                      <span className="ml-0.5 text-[10px] text-muted">{r.unit}</span>
                    </td>
                    <td className={`whitespace-nowrap py-2 text-right tabular-nums ${p ? p.tone : "text-muted"}`}>{p ? p.value : "—"}</td>
                    <td className="py-2 pl-2">
                      {p && p.percentile !== null ? (
                        <span className="flex items-center justify-end gap-1.5" title={formatPercent(p.percentile)}>
                          <span className="relative h-1.5 w-8 rounded-full bg-rule" aria-hidden="true">
                            <span
                              className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand"
                              style={{ left: `${Math.min(Math.max(p.percentile, 0), 1) * 100}%` }}
                            />
                          </span>
                          <span className="w-9 text-right text-xs tabular-nums text-ink-soft">{formatPercent(p.percentile)}</span>
                        </span>
                      ) : (
                        <span className="block text-right text-xs text-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ))}
      </Tabs>
    </div>
  );
}

// One investor group's net buy: the latest day, then one tab per period like the margin card
// (the period's total, buy / sell days, where it falls among same-length totals), and the running total
function NetCard({
  flow,
  copy,
  k,
}: {
  flow: ForeignSummary;
  copy: Copy;
  k: "foreign_net" | "trust_net" | "dealer_net";
}) {
  const max = Math.max(...flow.series.map((p) => Math.abs(p.value)), 1);
  const side = (v: number) => t(copy, v >= 0 ? "mkt_buy" : "mkt_sell");
  const line =
    flow.prev === null
      ? t(copy, "net_day_only", {
          date: flow.as_of,
          direction: side(flow.net),
          amount: hundredMillion(Math.abs(flow.net)),
        })
      : t(copy, "net_day_line", {
          date: flow.as_of,
          direction: side(flow.net),
          amount: hundredMillion(Math.abs(flow.net)),
          prev_direction: side(flow.prev),
          prev_amount: hundredMillion(Math.abs(flow.prev)),
        });
  return (
    <div className="min-w-0 space-y-4 rounded-xl bg-paper p-4">
      <PanelHead
        k={k}
        title={<Term k={k} />}
        date={flow.as_of}
        now={<span className="block">{line}</span>}
      />
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span
          className={`font-display text-[28px] font-semibold tabular-nums ${signTone(flow.net)}`}
        >
          {signedHundredMillion(flow.net)} {t(copy, "margin_unit")}
        </span>
        <Trend now={flow.net} prev={flow.prev} />
      </p>
      <p className="text-[15px] font-medium leading-relaxed text-ink">{line}</p>
      {flow.periods && flow.periods.length > 0 && (
        <Tabs
          labels={flow.periods.map((p) => t(copy, "periods_tab", { days: p.days }))}
        >
          {flow.periods.map((p) => (
            <div key={p.days} className="space-y-2">
              <p
                className={`text-[15px] font-semibold tabular-nums ${signTone(p.net)}`}
              >
                {signedHundredMillion(p.net)} {t(copy, "margin_unit")}
              </p>
              <p className="text-xs text-ink-soft">
                {t(copy, "net_period_line", {
                  days: p.days,
                  buy: p.buy_days,
                  sell: p.sell_days,
                  years: flow.years ?? 5,
                  pct: formatPercent(p.percentile),
                })}
              </p>
              <RangeBar
                low={p.low}
                high={p.high}
                current={p.net}
                text={{
                  low: `${signedHundredMillion(p.low)} 億`,
                  high: `${signedHundredMillion(p.high)} 億`,
                  current: `${signedHundredMillion(p.net)} 億`,
                }}
                labels={rangeLabels}
              />
            </div>
          ))}
        </Tabs>
      )}
      <More label={t(copy, "more")}>
        <figure className="space-y-2">
          <div
            className="relative flex h-28 items-stretch gap-px"
            role="img"
            aria-label={t(copy, "foreign_chart_aria", { days: flow.days })}
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-1/2 h-px bg-rule"
            />
            {flow.series.map((p) => (
              <span
                key={p.date}
                title={`${p.date} ${p.value > 0 ? "+" : ""}${formatOneDecimal(p.value)} 億元`}
                className="relative flex-1"
              >
                <span
                  className={`absolute inset-x-0 ${p.value >= 0 ? "bottom-1/2" : "top-1/2"} ${signBar(p.value)}`}
                  style={{ height: `${(Math.abs(p.value) / max) * 50}%` }}
                />
              </span>
            ))}
          </div>
          <div className="flex justify-between text-xs tabular-nums text-muted">
            <span>{flow.series[0]?.date}</span>
            <span>{flow.series[flow.series.length - 1]?.date}</span>
          </div>
          <figcaption className="text-sm text-ink-soft">
            {t(copy, "foreign_days", {
              days: flow.days,
              buy: flow.buy_days,
              sell: flow.sell_days,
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
        k="thermometer"
        title={t(copy, "market_thermo_title")}
        status={th.status}
      >
        <p>{t(copy, "market_thermo_note")}</p>
      </PanelHead>
      <div className="flex items-end justify-between gap-4">
        <p className="flex flex-wrap items-baseline gap-2 text-[40px] font-semibold leading-none tabular-nums tracking-tight text-ink">
          {formatPercent(th.median)}
          <Mood level={mood("thermometer", th.median)} />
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
              // coloured by zone: 相對低檔 green, 中間 yellow, 相對高檔 red (the zone labels below say the same)
              const tone =
                mid < market.low_below
                  ? "bg-status-low"
                  : mid > market.high_above
                    ? "bg-status-high"
                    : "bg-status-mid";
              return (
                <div
                  key={i}
                  className="flex flex-1 flex-col items-center justify-end gap-1"
                >
                  <span className="text-xs tabular-nums text-muted">{n}</span>
                  <div
                    className={`w-full rounded-t-[3px] ${tone}`}
                    style={{ height: `${(n / max) * 72}px` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-xs tabular-nums text-muted">
            <span>0%</span>
            <span>50%</span>
            <span>100%</span>
          </div>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
            {(["low", "mid", "high"] as const).map((z) => (
              <span key={z} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`size-2.5 rounded-sm ${z === "low" ? "bg-status-low" : z === "mid" ? "bg-status-mid" : "bg-status-high"}`}
                />
                {zoneLabel(z)}
              </span>
            ))}
          </p>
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
    <div className="min-w-0 space-y-4 rounded-xl bg-paper p-4">
      <PanelHead
        k="futures_oi"
        title={<Term k="futures_oi" />}
        date={futures.as_of}
        now={
          foreign && (
            <span className="block">
              {t(copy, "futures_lead", {
                net: formatNumber(Math.abs(foreign.net), 0),
                side: side(foreign.net),
                change:
                  foreign.change_1d === null ? "—" : lots(foreign.change_1d),
              })}
            </span>
          )
        }
      />
      {foreign && (
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span
            className={`font-display text-[28px] font-semibold tabular-nums ${signTone(foreign.net)}`}
          >
            {lots(foreign.net)} {t(copy, "futures_unit")}
          </span>
          <Mood level={mood("futures_oi", foreign.net)} />
        </p>
      )}
      {foreign && (
        <p className="text-[15px] font-medium leading-relaxed text-ink">
          {t(copy, "futures_lead", {
            net: formatNumber(Math.abs(foreign.net), 0),
            side: side(foreign.net),
            change: foreign.change_1d === null ? "—" : lots(foreign.change_1d),
          })}
        </p>
      )}
      {foreign && futures.periods && futures.periods.length > 0 && (
        <Tabs
          labels={futures.periods.map((p) => t(copy, "periods_tab", { days: p.days }))}
        >
          {futures.periods.map((p) => (
            <div key={p.days} className="space-y-2">
              <p
                className={`text-[15px] font-semibold tabular-nums ${signTone(p.change)}`}
              >
                {lots(p.change)} {t(copy, "futures_unit")}
              </p>
              <p className="text-xs text-ink-soft">
                {t(copy, "futures_period_line", { days: p.days })}
              </p>
            </div>
          ))}
        </Tabs>
      )}
      {foreign && futures.low !== undefined && futures.high !== undefined && (
        <div className="space-y-1">
          <RangeBar
            low={futures.low}
            high={futures.high}
            current={foreign.net}
            text={{
              low: `${lots(futures.low)} 口`,
              high: `${lots(futures.high)} 口`,
              current: `${lots(foreign.net)} 口`,
            }}
            labels={rangeLabels}
          />
          {futures.since && (
            <p className="text-xs text-muted">
              {t(copy, "futures_range_since", { since: futures.since })}
            </p>
          )}
        </div>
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
              <td className={`py-1.5 text-right font-semibold ${signTone(i.net)}`}>
                {lots(i.net)}
              </td>
              <td
                className={`py-1.5 text-right ${i.change_1d === null ? "" : signTone(i.change_1d)}`}
              >
                {i.change_1d === null ? "" : lots(i.change_1d)}
              </td>
              <td
                className={`py-1.5 text-right ${i.change_recent === null ? "" : signTone(i.change_recent)}`}
              >
                {i.change_recent === null ? "" : lots(i.change_recent)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <More label={t(copy, "more")}>
        {futures.history && futures.history.length > 1 && (
          <figure aria-label={t(copy, "futures_history_aria", { since: futures.since ?? "" })}>
            <IndexChart
              series={futures.history.map((p) => ({ date: p.date, close: p.value }))}
              label={t(copy, "futures_history_label")}
            />
          </figure>
        )}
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
                  className={`absolute inset-x-0 ${p.value >= 0 ? "bottom-1/2" : "top-1/2"} ${signBar(p.value)}`}
                  style={{ height: `${(Math.abs(p.value) / max) * 50}%` }}
                />
              </span>
            ))}
          </div>
          <div className="flex justify-between text-xs tabular-nums text-muted">
            <span>{futures.series[0]?.date}</span>
            <span>{futures.series[futures.series.length - 1]?.date}</span>
          </div>
        </figure>
      </More>
    </div>
  );
}

function DashboardPanel({ market, copy }: { market: MarketDoc; copy: Copy }) {
  const f = market.foreign;
  const f5 = f?.sums.find((x) => x.days === 5);
  const streak = market.week?.foreign_streak;
  const cal = market.calendar;
  const card = "space-y-1 rounded-xl bg-paper p-3";
  const row = "border-b border-rule/60 last:border-b-0";
  return (
    <div className="space-y-3">
      <PanelHead
        k="dashboard"
        title={t(copy, "dash_title")}
        date={market.us[0]?.as_of}
      >
        <span className="block">{t(copy, "dash_note")}</span>
        <span className="block">{t(copy, "mood_note")}</span>
      </PanelHead>
      <table className="w-full table-fixed text-sm">
        <thead>
          <tr className="border-b border-rule text-[11px] text-muted">
            <th scope="col" className="w-[34%] pb-1.5 text-left font-normal">{t(copy, "flows_table_item")}</th>
            <th scope="col" className="pb-1.5 text-right font-normal">{t(copy, "flows_table_latest")}</th>
            <th scope="col" className="pb-1.5 text-right font-normal">{t(copy, "dash_1d")}</th>
            <th scope="col" className="pb-1.5 text-right font-normal">{t(copy, "dash_col_5d")}</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {market.us.map((u) => (
            <tr key={u.symbol} className={row}>
              <th scope="row" className="truncate py-2 text-left font-medium text-ink">{u.name}</th>
              <td className="py-2 text-right text-ink">{formatNumber(u.close)}</td>
              <td className={`py-2 text-right ${u.change_1d === undefined ? "text-muted" : signTone(u.change_1d)}`}>
                {u.change_1d === undefined ? "—" : signed(u.change_1d)}
              </td>
              <td className={`py-2 text-right ${signTone(u.change)}`}>{signed(u.change)}</td>
            </tr>
          ))}
          {market.vix && (
            <tr className={row}>
              <th scope="row" className="py-2 text-left font-medium text-ink">
                <span className="flex items-center gap-1">
                  <Term k="us_vix" />
                  <Mood level={mood("us_vix", market.vix.close)} compact />
                </span>
              </th>
              <td className="py-2 text-right text-ink">{formatNumber(market.vix.close)}</td>
              <td className="py-2 text-right text-ink-soft">
                {market.vix.change_1d === undefined ? "—" : signed(market.vix.change_1d)}
              </td>
              <td className="py-2 text-right text-ink-soft">{signed(market.vix.change)}</td>
            </tr>
          )}
          {f && (
            <tr className={row}>
              <th scope="row" className="py-2 text-left font-medium text-ink">
                <Term k="foreign_net" />
              </th>
              <td className={`whitespace-nowrap py-2 text-right ${signTone(f.net)}`}>
                {signedHundredMillion(f.net)}
                <span className="ml-0.5 text-[10px] text-muted">{t(copy, "flows_unit_yi")}</span>
              </td>
              <td className="py-2 text-right text-muted">—</td>
              <td className={`whitespace-nowrap py-2 text-right ${f5 ? signTone(f5.net) : "text-muted"}`}>
                {f5 ? signedHundredMillion(f5.net) : "—"}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {f && streak && (
        <p className="text-xs tabular-nums text-ink-soft">
          {t(copy, "week_streak", {
            days: streak.days,
            side: t(copy, streak.side === "buy" ? "mkt_buy" : "mkt_sell"),
          })}
        </p>
      )}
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
      <PanelHead k={kind} date={b.as_of} status={b.status}>
        <span className="block">
          {t(copy, kind === "margin" ? "margin_date_note" : "short_date_note")}
        </span>
      </PanelHead>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-display text-[28px] font-semibold tabular-nums text-ink">
          {fmt(b.balance)}
        </span>
        <Trend now={b.balance} prev={b.prev} />
        <Mood level={mood(kind, b.percentile)} />
      </p>
      <Tabs
        labels={b.periods.map((p) => t(copy, "periods_tab", { days: p.days }))}
      >
        {b.periods.map((p) => (
          <div key={p.days} className="space-y-2">
            <p
              className={`flex flex-wrap items-center gap-2 text-[15px] font-semibold tabular-nums ${signTone(p.change)}`}
            >
              {signedFmt(p.change)}（{signed(p.pct)}）
              {p.status && (
                <StatusBadge level={p.status.level} text={p.status.badge} />
              )}
              <Mood level={mood(kind, p.percentile)} />
            </p>
            <p className="text-xs text-ink-soft">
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

function ReportSection({
  report,
  market,
}: {
  report: MarketReport;
  market: MarketDoc;
}) {
  const lead = report.sections.find((x) => x.key === "trend") ?? report.sections[0];
  const made = (
    <span className="mt-1.5 block text-xs tabular-nums text-muted">
      {t(copy, "report_generated", {
        time: report.generated_at.replace("T", " ").slice(5).replace("-", "/"),
      })}
    </span>
  );
  return (
    <Fold
      id="report"
      k="report"
      title={t(copy, "report_title")}
      summary={firstSentence(
        report.sections[0]?.text || report.sections[0]?.lines[0] || "",
      )}
      preview={
        <>
          <span className="line-clamp-3 text-[15px] leading-relaxed text-ink-soft">
            {lead?.text || lead?.lines.slice(0, 2).join("")}
          </span>
          {made}
        </>
      }
      date={report.as_of}
      note={
        <>
          <span className="block">
            {t(
              copy,
              report.source === "ai"
                ? "report_source_ai"
                : "report_source_template",
            )}
          </span>
          {/* folded behind the ★, never removed (PLAN.md section 2) */}
          <span className="block">{t(copy, "report_disclaimer")}</span>
        </>
      }
    >
      {report.stale && (
        <p className="rounded-lg bg-paper px-3 py-2 text-sm text-ink-soft">
          {t(copy, "report_stale")}
        </p>
      )}
      <ReportDigest market={market} report={report} />
      {made}
    </Fold>
  );
}

// the report's opening sentence, as the folded summary line
function firstSentence(text: string): string {
  const end = text.search(/[。！？]/);
  return end === -1 ? text : text.slice(0, end + 1);
}

function EventsAheadSection({ events }: { events: MarketEvent[] }) {
  return (
    <Fold
      id="ahead"
      k="ahead"
      title={t(copy, "ahead_title")}
      summary={
        events.length
          ? summary("ahead", {
              count: events.length,
              date: events[0].date.slice(5).replace("-", "/"),
              name: events[0].name,
            })
          : t(copy, "ahead_none")
      }
      preview={
        events.length > 0 && (
          <span className="block space-y-2.5">
            {events.slice(0, 3).map((e) => (
              <span key={`${e.date}-${e.name}`} className="flex items-center gap-3">
                <DateTile date={e.date} weekday={e.weekday} />
                <span className="line-clamp-2 min-w-0 flex-1 text-[15px] leading-snug text-ink">{e.name}</span>
              </span>
            ))}
          </span>
        )
      }
      note={<span className="block">{t(copy, "ahead_note")}</span>}
    >
      {events.length === 0 ? (
        <p className="text-ink-soft">{t(copy, "ahead_none")}</p>
      ) : (
        <ul className="divide-y divide-rule">
          {events.map((e) => (
            <li
              key={`${e.date}-${e.name}`}
              className="flex items-center gap-3 py-2.5 text-[15px] leading-snug"
            >
              <DateTile date={e.date} weekday={e.weekday} />
              <span className="flex-1 text-ink">
                {e.code ? (
                  <Link href={`/stock/${e.code}/`} className="hover:text-brand">
                    {e.name}
                  </Link>
                ) : (
                  e.name
                )}
                {e.time && (
                  <span className="mt-0.5 block text-xs text-muted">{e.time}</span>
                )}
              </span>
              {e.soon && (
                <StatusBadge level="mid" text={t(copy, "ahead_soon")} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Fold>
  );
}
