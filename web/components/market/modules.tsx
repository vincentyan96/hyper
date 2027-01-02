import Link from "next/link";

import IndexChart from "@/components/IndexChartLazy";
import DateTile from "@/components/DateTile";
import HeroPeriods, { type HeroPeriod } from "@/components/HeroPeriods";
import IndexHero from "@/components/IndexHero";
import IndexKlines from "@/components/IndexKlines";
import Collapsible from "@/components/Collapsible";
import Info from "@/components/Info";
import GroupMap from "@/components/GroupMap";
import IndustryMap from "@/components/IndustryMap";
import StarNote, { BangIcon } from "@/components/StarNote";
import StatusBadge from "@/components/StatusBadge";
import More from "@/components/More";
import RangeBar from "@/components/RangeBar";
import Tabs from "@/components/Tabs";
import Term, { Label } from "@/components/Term";
import type { ModuleItem } from "@/components/ModuleList";
import * as Art from "@/components/market/CardArt";
import ModulePicks, { PicksEditor } from "@/components/ModulePicks";
import WeekBoard from "@/components/WeekBoard";
import { ReportDigest } from "@/components/MarketDigest";
import PeriodStrip from "@/components/PeriodStrip";
import { signBar, signTone } from "@/lib/tone";
import { isMainPeriod, periodKey, signSentence } from "@/lib/periods";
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
import Mood from "@/components/Mood";
import { defaultPicks, type FigureModule, isLongWindow, flowWeeks, marketFigures, weekTiles } from "@/lib/metrics/figures";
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

export const figures = marketFigures(getMarket(), getGroups().groups, (k, v) => t(copy, k, v));
const picked = defaultPicks(getMarket());

// The figures the reader picked from a module, on its card, and the list to pick them from (spec M18)
function picksOf(module: FigureModule) {
  const props = {
      id: module,
      figures: figures[module],
      defaults: picked[module],
      text: {
        count: t(copy, "picks_count"),
        full: t(copy, "picks_full"),
        done: t(copy, "picks_done"),
        reset: t(copy, "picks_reset"),
        empty: t(copy, "picks_empty"),
        sections: t(copy, "picks_sections"),
        slots: [t(copy, "picks_left"), t(copy, "picks_middle"), t(copy, "picks_right")],
      },
  };
  return { figures: <ModulePicks {...props} />, editor: <PicksEditor {...props} slots={module === "industry_map"} /> };
}

const foldLabels = { more: content.labels.more, less: content.labels.less };

// A market module: its card, and the sheet it opens
function Fold({
  id,
  k,
  title,
  summary,
  preview,
  picks,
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
  /** shows the figures picked from this module, under the preview */
  picks?: FigureModule;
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
      {...(picks && picksOf(picks))}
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

export function moduleLabels() {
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
          // the name on the module itself
          : (content.indicators[m.title].term ?? content.indicators[m.title].label),
      node: nodes[m.id],
    }));
}

function PositionSection({ market }: { market: MarketDoc }) {
  const pe = market.valuation?.pe?.status;
  const thermo = market.thermometer?.status;
  // tabs without data are left out (spec 0: missing data is hidden)
  const tabs: [string, string, React.ReactNode][] = [
    [
      "valuation",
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
      "thermo",
      t(copy, "tab_thermo"),
      market.thermometer && <ThermometerSection market={market} copy={copy} />,
    ],
    [
      "cycle",
      t(copy, "tab_cycle"),
      market.cycle && <CycleSection cycle={market.cycle} copy={copy} />,
    ],
    ["vix", t(copy, "tab_vix"), <VixPanel key="vix" market={market} />],
  ];
  const shown = tabs.filter(([, , node]) => node);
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
      picks="position"
      preview={market.valuation?.pe && <Art.Position pe={market.valuation.pe} label={t(copy, "art_position")} ends={[t(copy, "art_low", { value: formatOneDecimal(market.valuation.pe.low) }), t(copy, "art_high", { value: formatOneDecimal(market.valuation.pe.high) })]} />}
    >
      <Tabs labels={shown.map(([, label]) => label)}>
        {shown.map(([key, , node]) => (
          // the 客製化 page links to the tab of one figure (lib/custom/links.ts)
          <div key={key} id={`position-${key}`} className="scroll-mt-40">{node}</div>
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
      picks="industry_map"
      preview={<Art.Mosaic zones={zones.map((i) => i.valuation_zone!)} label={t(copy, "art_industry_map")} />}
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
export function MarketHero({ market }: { market: MarketDoc }) {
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
  // 近 3 個月 and 近半年 are 60 and 120 trading days, the same length as the report's 近 60 日
  const candles = getIndexCandles("TAIEX");
  const since = (days: number) => {
    const before = candles?.at(-1 - days)?.close;
    return before ? idx.close / before - 1 : null;
  };
  const periods: HeroPeriod[] = ([["3m", since(60)], ["6m", since(120)], ["ytd", idx.ytd]] as const).flatMap(([id, v]) =>
    v === null ? [] : [{ id, label: t(copy, id === "ytd" ? "hero_ytd" : `hero_since_${id}`), value: signed(v), sign: v }],
  );
  return (
      <IndexHero
        name={t(copy, "snapshot_index")}
        close={idx.close}
        change={idx.change}
        pct={idx.change_pct}
        closeLabel={t(copy, "hero_close", { date: idx.as_of.slice(5).replace("-", "/") })}
        periods={<HeroPeriods periods={periods} change={t(copy, "hero_change")} />}
        stats={[
          { label: t(copy, "hero_high"), value: formatNumber(idx.high_52w, 0) },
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

/** 看重點 and 看分析: every market module in the default order, shown by the market page and offered on 客製化. */
export function marketModules(): { summary: ModuleItem[]; analysis: ModuleItem[] } {
  const market = getMarket();
  return {
    summary: modules("market", {
      report: market.report && <ReportSection report={market.report} market={market} />,
      ahead: <EventsAheadSection events={market.events_3m} />,
      week: market.week && <EventsSection market={market} />,
    }),
    analysis: modules("market-analysis", {
      move: <MoveSection market={market} />,
      attribution: market.attribution && <AttributionSection attr={market.attribution} copy={copy} />,
      position: <PositionSection market={market} />,
      flows: (market.margin || market.foreign || market.short || market.futures) && (
        <FlowsSection market={market} copy={copy} />
      ),
      industry_map: market.industry_map && <IndustryMapSection market={market} />,
      industry_track: market.industry_map && <IndustryTrackSection market={market} />,
    }),
  };
}

function CoveredIndustryMap({ market }: { market: MarketDoc }) {
  const map = market.industry_map!;
  const im = content.industry_map;
  const pct = (v: number) => formatPercent(v);
  return (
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
          tile_note: `${t(copy, "group_covered_title")}。${t(copy, "industry_tile_note")}`,
          disclaimer: copy.disclaimer,
        }}
      />
  );
}

// 產業追蹤: the official-industry tiles of covered stocks (day change, valuation, revenue)
function IndustryTrackSection({ market }: { market: MarketDoc }) {
  const map = market.industry_map!;
  return (
    <Fold
      id="industry-track"
      k="industry_track"
      title={content.indicators.industry_track.term ?? content.indicators.industry_track.label}
      summary={summary("industry_track", {
        industries: map.industries.length,
        count: map.industries.reduce((n, i) => n + i.count, 0),
      })}
      picks="industry_track"
      preview={<Art.Columns values={map.industries.flatMap((i) => i.change ?? []).sort((a, b) => b - a)} label={t(copy, "art_industry_track")} />}
    >
      <CoveredIndustryMap market={market} />
    </Fold>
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
      picks="week"
      note={<span className="block">{t(copy, "events_note")}</span>}
    >
      <WeekBoard
        tiles={weekTiles(market, (k, v) => t(copy, k, v))}
        flows={flowWeeks(market, (k, v) => t(copy, k, v))}
        text={{
          moves: t(copy, "fig_week_index"),
          change: t(copy, "week_change_tile"),
          flows: t(copy, "week_flow_label"),
          total: t(copy, "week_flow_total"),
          total_change: t(copy, "week_flow_total_change"),
          weekdays: t(copy, "week_days"),
        }}
      />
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
      picks="move"
    >
      <IndexKlines market={market} copy={copy} />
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
      picks="attribution"
      preview={<Art.Columns values={[...attr.up, ...attr.down].map((r) => r.points).sort((a, b) => b - a)} label={t(copy, "art_attribution")} />}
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
  const windows = (mv.pe?.windows ?? []).filter((w) => isLongWindow(w.key));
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
      {windows.length > 0 && (
        <Tabs
          labels={windows.map((w) => t(copy, `win_${w.key}`))}
          // the longest window first: the same period as the status badge above
          initial={windows.length - 1}
        >
          {windows.map((w) => (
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
  const parts: [string, string, React.ReactNode][] = [
    ["foreign", t(copy, "futures_foreign"), foreign && <NetCard flow={foreign} copy={copy} k="foreign_net" />],
    ["trust", t(copy, "futures_trust"), trust && <NetCard flow={trust} copy={copy} k="trust_net" />],
    ["dealer", t(copy, "futures_dealer"), dealer && <NetCard flow={dealer} copy={copy} k="dealer_net" />],
    ["margin", t(copy, "flows_tab_margin"), margin && <BalanceCard b={margin} kind="margin" />],
    ["short", t(copy, "flows_tab_short"), market.short && <BalanceCard b={market.short} kind="short" />],
    ["futures", t(copy, "flows_tab_futures"), futures && <FuturesBlock futures={futures} copy={copy} />],
  ];
  const shown = parts.filter(([, , node]) => node);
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
      picks="flows"
      preview={foreign && <Art.Columns values={foreign.series.slice(-20).map((p) => p.value)} label={t(copy, "art_flows")} />}
      note={
        <>
          <span className="block">{t(copy, "period_note")}</span>
          <span className="block">{t(copy, "flows_note")}</span>
          <span className="block">{t(copy, "futures_note")}</span>
          <span className="block">{t(copy, "mood_note")}</span>
        </>
      }
    >
      {/* choose whose money, then every period of it is on one screen */}
      <Tabs labels={shown.map(([, label]) => label)}>
        {shown.map(([key, , node]) => (
          // the 客製化 page links to the tab of one figure (lib/custom/links.ts)
          <div key={key} id={`flows-${key}`} className="scroll-mt-40">{node}</div>
        ))}
      </Tabs>
    </Fold>
  );
}

const periodLabel = (days: number) => t(copy, periodKey(days));

/** The main periods as cells, and the line that sums them up. */
function strip<P extends { days: number }>(periods: P[], value: (p: P) => number, words: [string, string], cell: (p: P) => { text: string; sub?: string; detail?: React.ReactNode }) {
  const cells = periods.filter((p) => isMainPeriod(p.days)).map((p) => ({ days: p.days, label: periodLabel(p.days), value: value(p), ...cell(p) }));
  const lead = signSentence(cells, {
    up: t(copy, words[0]), down: t(copy, words[1]), all: t(copy, "periods_all"), part: t(copy, "periods_part"), join: "、", between: "；", end: "。",
  });
  return { cells, lead, hint: t(copy, "periods_choose") };
}

/** Every period of one amount, folded: the main ones already stand above. */
function PeriodTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: { days: number; cells: React.ReactNode[] }[] }) {
  return (
    <table className="w-full text-sm tabular-nums">
      <caption className="pb-1.5 text-left text-xs leading-relaxed text-muted">{caption}</caption>
      <thead>
        <tr className="border-b border-rule text-xs text-muted">
          {[t(copy, "periods_col"), ...columns].map((c, i) => (
            <th key={c} scope="col" className={`py-1.5 font-normal ${i ? "text-right" : "text-left"}`}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.days} className="border-b border-rule last:border-b-0">
            <th scope="row" className="py-1.5 text-left font-normal text-ink-soft">{periodLabel(r.days)}</th>
            {r.cells.map((c, i) => (
              <td key={i} className="py-1.5 text-right">{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const toned = (v: number, text: string) => <span className={signTone(v)}>{text}</span>;

// One investor group's net buy: the latest day and where it falls among past days, the totals of the
// three main periods, and the daily chart; every period with its past range is one tap further
function NetCard({
  flow,
  copy,
  k,
}: {
  flow: ForeignSummary;
  copy: Copy;
  k: "foreign_net" | "trust_net" | "dealer_net";
}) {
  const yi = (v: number) => `${signedHundredMillion(v)} ${t(copy, "flows_unit_yi")}`;
  const day = flow.periods?.find((p) => p.days === 1);
  const sums = flow.periods?.filter((p) => p.days > 1) ?? [];
  return (
    <div className="min-w-0 space-y-4 pt-2">
      <PanelHead
        k={k}
        title={<Term k={k} />}
        date={flow.as_of}
      />
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span
          className={`font-display text-[28px] font-semibold tabular-nums ${signTone(flow.net)}`}
        >
          {signedHundredMillion(flow.net)} {t(copy, "margin_unit")}
        </span>
        <Trend now={flow.net} prev={flow.prev} />
      </p>
      {day && (
        <RangeBar
          low={day.low}
          high={day.high}
          current={day.net}
          text={{ low: yi(day.low), high: yi(day.high), current: yi(day.net) }}
          labels={rangeLabels}
          quiet
        />
      )}
      {/* the day itself is the big number above, so the sums start at 5 days */}
      <PeriodStrip
        title={t(copy, "periods_sum", { unit: t(copy, "margin_unit") })}
        {...strip(sums, (p) => p.net, ["mkt_buy", "mkt_sell"], (p) => ({
          text: signedHundredMillion(p.net),
          detail: (
            <div className="space-y-1">
              <p className="text-xs text-muted">{t(copy, "periods_past", { period: periodLabel(p.days), years: flow.years ?? 5 })}</p>
              <RangeBar low={p.low} high={p.high} current={p.net} text={{ low: yi(p.low), high: yi(p.high), current: yi(p.net) }} labels={rangeLabels} quiet />
            </div>
          ),
        }))}
        days={{
          label: t(copy, "periods_daily", { unit: t(copy, "margin_unit") }),
          points: flow.series.map((x) => ({ ...x, text: `${x.value > 0 ? "+" : ""}${formatOneDecimal(x.value)}` })),
        }}
      />
      {sums.length > 0 && (
        <More label={t(copy, "periods_more")}>
          <PeriodTable
            caption={t(copy, "periods_range", { years: flow.years ?? 5, unit: t(copy, "margin_unit") })}
            columns={[t(copy, "periods_total"), t(copy, "range_low"), t(copy, "range_high")]}
            rows={sums.map((p) => ({
              days: p.days,
              cells: [toned(p.net, signedHundredMillion(p.net)), signedHundredMillion(p.low), signedHundredMillion(p.high)],
            }))}
          />
        </More>
      )}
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
  const lots = (v: number) =>
    `${v > 0 ? "+" : v < 0 ? "-" : ""}${formatNumber(Math.abs(v), 0)}`;
  return (
    <div className="min-w-0 space-y-4 pt-2">
      <PanelHead
        k="futures_oi"
        title={<Term k="futures_oi" />}
        date={futures.as_of}
      />
      {foreign && (
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="w-full text-xs text-muted">{t(copy, "futures_who")}</span>
          <span
            className={`font-display text-[28px] font-semibold tabular-nums ${signTone(foreign.net)}`}
          >
            {lots(foreign.net)} {t(copy, "futures_unit")}
          </span>
          <Mood level={mood("futures_oi", foreign.net)} />
        </p>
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
            quiet
          />
        </div>
      )}
      {foreign && (
        <PeriodStrip
          title={t(copy, "periods_futures", { unit: t(copy, "futures_unit") })}
          {...strip(futures.periods ?? [], (p) => p.change, ["periods_more_of", "periods_less_of"], (p) => ({ text: lots(p.change) }))}
          days={{
            label: t(copy, "periods_daily_level", { unit: t(copy, "futures_unit") }),
            points: futures.series.map((x) => ({ ...x, text: lots(x.value) })),
          }}
        />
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
              {t(copy, "futures_col_recent", { period: periodLabel(futures.recent_days) })}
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
        {(futures.periods ?? []).length > 0 && (
          <PeriodTable
            caption={t(copy, "periods_futures", { unit: t(copy, "futures_unit") })}
            columns={[t(copy, "periods_diff")]}
            rows={(futures.periods ?? []).map((p) => ({ days: p.days, cells: [toned(p.change, lots(p.change))] }))}
          />
        )}
      </More>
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
  const signedNumber = (v: number) =>
    kind === "margin" ? signedHundredMillion(v) : `${v > 0 ? "+" : v < 0 ? "-" : ""}${formatNumber(Math.abs(v), 0)}`;
  return (
    <div className="min-w-0 space-y-4 pt-2">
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
      <RangeBar
        low={b.low}
        high={b.high}
        current={b.balance}
        text={{ low: fmt(b.low), high: fmt(b.high), current: fmt(b.balance) }}
        labels={rangeLabels}
        quiet
      />
      <PeriodStrip
        title={t(copy, "periods_change", { unit: t(copy, kind === "margin" ? "margin_unit" : "lots_unit") })}
        {...strip(b.periods, (p) => p.change, ["periods_more_of", "periods_less_of"], (p) => ({ text: signedNumber(p.change), sub: signed(p.pct),
          detail: (
            <p className="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
              {t(copy, "periods_rank", { period: periodLabel(p.days), years: b.years, pct: formatPercent(p.percentile) })}
              <Mood level={mood(kind, p.percentile)} />
            </p>
          ),
        }))}
      />
      <More label={t(copy, "more")}>
        <PeriodTable
          caption={t(copy, "periods_change", { unit: t(copy, kind === "margin" ? "margin_unit" : "lots_unit") })}
          columns={[t(copy, "periods_diff"), t(copy, "periods_pct"), t(copy, "periods_mood")]}
          rows={b.periods.map((p) => ({
            days: p.days,
            cells: [toned(p.change, signedNumber(p.change)), toned(p.change, signed(p.pct)), <Mood key="m" level={mood(kind, p.percentile)} compact />],
          }))}
        />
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
  const gist = firstSentence(report.sections[0]?.text || report.sections[0]?.lines[0] || "");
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
      summary={gist}
      picks="report"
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
          <span className="block">{t(copy, "period_note")}</span>
          {/* folded behind the ⓘ, never removed (PLAN.md section 2) */}
          <span className="block">{t(copy, "report_disclaimer")}</span>
        </>
      }
    >
      {report.stale && (
        <p className="rounded-lg bg-paper px-3 py-2 text-sm text-ink-soft">
          {t(copy, "report_stale")}
        </p>
      )}
      {(lead?.text || lead?.lines.length) && (
        <p className="text-[15px] leading-relaxed text-ink-soft">{lead.text || lead.lines.slice(0, 2).join("")}</p>
      )}
      <ReportDigest market={market} report={report} />
      {made}
    </Fold>
  );
}

// the report's opening sentence, as the headline of its card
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
