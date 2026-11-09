import type { Metadata } from "next";
import Link from "next/link";

import { BellRing, Circle, Landmark, Wallet } from "lucide-react";

import IndexChart from "@/components/IndexChartLazy";
import Collapsible from "@/components/Collapsible";
import Info from "@/components/Info";
import GroupMap from "@/components/GroupMap";
import IndustryMap from "@/components/IndustryMap";
import StatTile, { StatGroup } from "@/components/StatTile";
import StatusBadge from "@/components/StatusBadge";
import More from "@/components/More";
import Change from "@/components/Change";
import RangeBar from "@/components/RangeBar";
import Tabs from "@/components/Tabs";
import Term, { Label } from "@/components/Term";
import ModuleList from "@/components/ModuleList";
import { ReportDigest, WeekFacts } from "@/components/MarketDigest";
import PercentileBar from "@/components/PercentileBar";
import { getContent, summary } from "@/lib/content";
import { SIGNAL_FILL, SIGNALS } from "@/lib/cycle";
import { getCopy, getGroups, getIndex, getMarket, t } from "@/lib/data";
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import Mood from "@/components/Mood";
import { MODULES } from "@/lib/modules/registry";
import { mood } from "@/lib/status/moodRules";
import {
  ALERT_THRESHOLDS,
  dailyMoveAlert,
  type MoveAlert,
} from "@/lib/status/alertThresholds";
import type {
  Attribution,
  AttributionStock,
  Copy,
  CycleSignal,
  CycleSummary,
  BalanceSummary,
  IndicatorStatus,
  ForeignSummary,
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
  aside,
  date,
  now,
  note,
  children,
}: {
  id: string;
  k: string;
  title: string;
  summary: string;
  aside?: string;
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
      aside={aside}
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
    >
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
              </p>
            </>
          )}
          <p className="text-sm text-ink-soft">{t(copy, "vix_pending")}</p>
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
    </Fold>
  );
}

function IndustryMapSection({ market }: { market: MarketDoc }) {
  const map = market.industry_map!;
  const im = content.industry_map;
  const pct = (v: number) => formatPercent(v);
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
    >
      <GroupMap
        groups={getGroups().groups}
        text={{
          title: t(copy, "group_map_title"),
          note: t(copy, "group_map_note"),
          times: t(copy, "group_unit_times"),
          tile_used: t(copy, "group_tile_used"),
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
      <div className="space-y-3 border-t border-rule pt-4">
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
          }}
        />
      </div>
    </Fold>
  );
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
          <span className="flex gap-3">
            <Link
              href="/glossary/"
              className="text-sm text-brand underline-offset-4 hover:underline"
            >
              {content.glossary_page.nav}
            </Link>
            <Link
              href="/market/guide/"
              className="text-sm text-brand underline-offset-4 hover:underline"
            >
              {t(copy, "guide_title")}
            </Link>
          </span>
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
              <span>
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
        <div className="space-y-5 sm:space-y-6">
          <SummaryStats market={market} />
          <ModuleList
            page="market"
            items={modules("market", {
              report: market.report && (
                <ReportSection report={market.report} market={market} />
              ),
              ahead: <EventsAheadSection events={market.events_3m} />,
              alerts: <AlertsSection market={market} />,
              week: <EventsSection market={market} />,
            })}
            labels={moduleLabels()}
          />
        </div>
        <div className="space-y-5 sm:space-y-6">
          <ModuleList
            page="market-analysis"
            items={modules("market-analysis", {
              move: <MoveSection market={market} />,
              position: <PositionSection market={market} />,
              industry_map: market.industry_map && (
                <IndustryMapSection market={market} />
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

// Summary tab header: headline numbers as a stat group (the index itself is in the page header)
function SummaryStats({ market }: { market: MarketDoc }) {
  const pe = market.valuation?.pe?.status;
  const f = market.foreign;
  const on = market.alerts.filter((a) => a.on).length;
  return (
    <StatGroup cols={3}>
      <StatTile
        icon={Landmark}
        index={0}
        label={t(copy, "home_stat_valuation")}
        value={pe ? <StatusBadge level={pe.level} text={pe.badge} /> : "—"}
        detail={
          market.valuation?.pe && (
            <Mood level={mood("market_pe", market.valuation.pe.percentile)} />
          )
        }
      />
      {f && (
        <StatTile
          icon={Wallet}
          index={1}
          label={t(copy, "mkt_stat_foreign")}
          value={`${signedHundredMillion(f.net)} ${t(copy, "margin_unit")}`}
          detail={<Mood level={mood("foreign_net", f.net)} />}
        />
      )}
      <StatTile
        icon={BellRing}
        index={2}
        href="#alerts"
        label={t(copy, "alert_title")}
        value={t(copy, "alert_count", { on, total: market.alerts.length })}
      />
    </StatGroup>
  );
}

// the indicator behind each history-position alert
const ALERT_INDICATOR: Record<string, string> = {
  pe_high: "market_pe",
  pb_high: "market_pb",
  margin_high: "margin",
  short_extreme: "short",
  vix_high: "us_vix",
  foreign_sell: "foreign_net",
  fast_move: "index_move",
};

function AlertInfo({
  k,
  level,
  badge,
  text,
}: {
  k: string;
  level: Status["level"];
  badge: string;
  text?: string;
}) {
  const ind = ALERT_INDICATOR[k];
  if (!ind) return null;
  return (
    <Info
      k={ind}
      now={
        <>
          <StatusBadge level={level} text={badge} />
          {text && <span className="block">{text}</span>}
        </>
      }
    />
  );
}

function AlertsSection({ market }: { market: MarketDoc }) {
  const on = market.alerts.filter((a) => a.on);
  const off = market.alerts.filter((a) => !a.on);
  return (
    <Fold
      id="alerts"
      k="alerts"
      title={t(copy, "alert_title")}
      summary={
        on.length
          ? summary("alerts", {
              count: on.length,
              first: on[0].rule,
            })
          : summary("alerts_none")
      }
      aside={t(copy, "alert_count", {
        on: on.length,
        total: market.alerts.length,
      })}
      note={<span className="block">{t(copy, "alert_note")}</span>}
    >
      <ul className="space-y-2">
        {on.map((a) => (
          <li key={a.key} className="rounded-xl bg-paper p-3">
            <p className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-ink-soft">
              {a.rule}
              <span className="flex items-center gap-2">
                <StatusBadge level={a.level} text={a.badge} />
                <AlertInfo
                  k={a.key}
                  level={a.level}
                  badge={a.badge}
                  text={a.text}
                />
              </span>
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
            <Circle
              size={14}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-muted"
            />
            <span className="flex flex-1 flex-wrap items-center justify-between gap-2">
              {a.rule}
              <span className="flex items-center gap-2">
                <StatusBadge level={a.level} text={a.badge} />
                <AlertInfo k={a.key} level={a.level} badge={a.badge} />
              </span>
            </span>
          </li>
        ))}
      </ul>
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
    >
      {market.week ? (
        <>
          <WeekFacts market={market} />
          {market.events.length > 0 && (
            <More label={t(copy, "digest_full")}>
              <ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-ink">
                {market.events.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </More>
          )}
        </>
      ) : market.events.length ? (
        <ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-ink">
          {market.events.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-soft">{t(copy, "events_none")}</p>
      )}
      <p className="text-xs text-muted">{t(copy, "events_note")}</p>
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
    >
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
    </Fold>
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
    <Fold
      id="index"
      k="taiex"
      title={t(copy, "market_index_title")}
      date={index.as_of}
      summary={summary("index", {
        ytd: signed(index.ytd),
        from_high: signed(index.from_high_52w),
      })}
      now={
        <span className="block">
          {formatNumber(index.close)}（{t(copy, "market_ytd")}{" "}
          {signed(index.ytd)}）
        </span>
      }
    >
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
    </Fold>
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
      note={
        <span className="block">
          {t(copy, "attr_note", { excluded: attr.excluded })}
        </span>
      }
    >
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
    </Fold>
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
          <p className="text-xs text-muted">
            <Label k={key === "mv_pe" ? "market_pe" : "market_pb"} />
          </p>
          <p className="flex items-baseline gap-2 text-[34px] font-semibold leading-none tabular-nums tracking-tight text-ink">
            {formatNumber(pos.current)}
            <Mood
              level={mood(
                key === "mv_pe" ? "market_pe" : "market_pb",
                pos.percentile,
              )}
            />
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
      {mv.pe && mv.pe.windows.length > 0 && (
        <Tabs
          labels={mv.pe.windows.map((w) => t(copy, `win_${w.key}`))}
          // the longest window first: the same period as the status badge above
          initial={mv.pe.windows.length - 1}
        >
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
        <Term k="market_pe" />
        <Term k="percentile" />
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
      date={(margin ?? foreign)!.as_of}
      summary={
        foreign
          ? summary("flows", {
              margin: marginBadge,
              direction: summary(foreign.net >= 0 ? "buy" : "sell"),
              amount: hundredMillion(Math.abs(foreign.net)),
            })
          : summary("flows_margin_only", { margin: marginBadge })
      }
      note={
        <>
          <span className="block">{t(copy, "flows_note")}</span>
          <span className="block">{t(copy, "futures_note")}</span>
          <span className="block">{t(copy, "mood_note")}</span>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {margin && <BalanceCard b={margin} kind="margin" />}
        {market.short && <BalanceCard b={market.short} kind="short" />}
        {futures && <FuturesBlock futures={futures} copy={copy} />}
        {foreign && <NetCard flow={foreign} copy={copy} k="foreign_net" />}
        {trust && <NetCard flow={trust} copy={copy} k="trust_net" />}
        {dealer && <NetCard flow={dealer} copy={copy} k="dealer_net" />}
      </div>
    </Fold>
  );
}

// One investor group's net buy on the latest trading day, laid out like the balance cards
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
        <span className="font-display text-[28px] font-semibold tabular-nums text-ink">
          {signedHundredMillion(flow.net)} {t(copy, "margin_unit")}
        </span>
        <Trend now={flow.net} prev={flow.prev} />
        <Mood level={mood(k, flow.net)} />
      </p>
      <p className="text-[15px] font-medium leading-relaxed text-ink">{line}</p>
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
                  className={`absolute inset-x-0 ${p.value >= 0 ? "bottom-1/2 bg-accent" : "top-1/2 bg-accent/40"}`}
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
                  <span className="text-xs tabular-nums text-muted">{n}</span>
                  <div
                    className={`w-full ${tone}`}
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
      {foreign && <Mood level={mood("futures_oi", foreign.net)} />}
      {foreign && (
        <p className="text-[15px] font-medium leading-relaxed text-ink">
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
          <div className="flex justify-between text-xs tabular-nums text-muted">
            <span>{futures.series[0]?.date}</span>
            <span>{futures.series[futures.series.length - 1]?.date}</span>
          </div>
        </figure>
      </More>
    </div>
  );
}

// tinted box per daily-move alert; the words beside it carry the same meaning
const MOVE_ALERT_TONE: Record<MoveAlert, string> = {
  green: "border-status-low/30 bg-status-low/10",
  yellow: "border-status-mid/40 bg-status-mid/15",
  red: "border-status-high/40 bg-status-high/15",
};

function PeriodPanel({
  periods,
  market,
  copy,
}: {
  periods: NonNullable<MarketDoc["periods"]>;
  market: MarketDoc;
  copy: Copy;
}) {
  const day = market.index?.change_pct;
  const alert = dailyMoveAlert(day);
  const pct = (v: number) => formatPercent(v);
  return (
    <div
      className={`space-y-4 ${alert ? `rounded-xl border p-4 ${MOVE_ALERT_TONE[alert]}` : ""}`}
    >
      <PanelHead
        k="index_move"
        title={t(copy, "periods_title")}
        date={periods.as_of}
        now={<Now status={periods.items[0]?.status} />}
      >
        <span className="block">
          {t(copy, "move_alert_rule", {
            yellow: pct(ALERT_THRESHOLDS.yellow),
            red: pct(ALERT_THRESHOLDS.red),
          })}
        </span>
        {periods.items[0]?.status?.rule && (
          <span className="block">{periods.items[0].status.rule}</span>
        )}
        <span className="block">
          {t(copy, "periods_basis_all", {
            since: periods.items[0]?.since ?? "",
            count: formatNumber(periods.items[0]?.count ?? 0, 0),
          })}
        </span>
      </PanelHead>
      {alert && day !== null && day !== undefined && (
        <p className="text-sm font-medium text-ink">
          {t(copy, `move_alert_${alert}`, {
            pct: signed(day),
            yellow: pct(ALERT_THRESHOLDS.yellow),
            red: pct(ALERT_THRESHOLDS.red),
          })}
        </p>
      )}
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
  const card = "space-y-1 rounded-xl bg-paper p-3";
  return (
    <div className="space-y-4">
      <PanelHead
        k="dashboard"
        title={t(copy, "dash_title")}
        date={market.us[0]?.as_of}
      >
        <span className="block">{t(copy, "dash_note")}</span>
        <span className="block">{t(copy, "mood_note")}</span>
      </PanelHead>
      <div className="grid grid-cols-2 gap-3">
        {market.us.map((u) => (
          <div key={u.symbol} className={card}>
            <p className="flex items-center justify-between gap-2 text-xs text-muted">
              {u.name}
              <Mood level={mood("us_index_day", u.change_1d)} />
            </p>
            <p className="text-lg font-semibold tabular-nums text-ink">
              {formatNumber(u.close)}
            </p>
            {u.change_1d !== undefined && (
              <p className="text-xs tabular-nums text-ink-soft">
                {t(copy, "dash_1d")} {signed(u.change_1d)}
              </p>
            )}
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
            <p className="flex items-center justify-between gap-2 text-xs text-muted">
              <Term k="us_vix" />
              <Mood level={mood("us_vix", market.vix.close)} />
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
            <p className="flex items-center justify-between gap-2 text-xs text-muted">
              <Term k="foreign_net" />
              <Mood level={mood("foreign_net", f.net)} />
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

function ReportSection({
  report,
  market,
}: {
  report: MarketReport;
  market: MarketDoc;
}) {
  return (
    <Fold
      id="report"
      k="report"
      title={t(copy, "report_title")}
      summary={firstSentence(
        report.sections[0]?.text || report.sections[0]?.lines[0] || "",
      )}
      aside={t(copy, "report_generated", {
        time: report.generated_at.replace("T", " ").slice(5),
      })}
      date={report.as_of}
      note={
        <span className="block">
          {t(
            copy,
            report.source === "ai"
              ? "report_source_ai"
              : "report_source_template",
          )}
        </span>
      }
    >
      {report.stale && (
        <p className="rounded-lg bg-paper px-3 py-2 text-sm text-ink-soft">
          {t(copy, "report_stale")}
        </p>
      )}
      <ReportDigest market={market} report={report} />
      {report.kind === "analysis" ? (
        <div className="space-y-2 border-t border-rule pt-4">
          <h3 className="text-sm font-semibold text-ink">
            {t(copy, "digest_analysis")}
          </h3>
          <ReportText report={report} />
        </div>
      ) : (
        <More label={t(copy, "digest_full")}>
          <ReportText report={report} />
        </More>
      )}
      <p className="border-t border-rule pt-3 text-xs leading-relaxed text-muted">
        {t(copy, "report_disclaimer")}
      </p>
    </Fold>
  );
}

// The report sentences (template) or the AI analysis paragraphs
function ReportText({ report }: { report: MarketReport }) {
  return (
    <div className="space-y-4">
      {report.sections.map((sec, i) => (
        <div key={sec.key} className="space-y-1">
          {sec.group && sec.group !== report.sections[i - 1]?.group && (
            <h3 className="pt-2 text-base font-semibold text-ink first:pt-0">
              {sec.group}
            </h3>
          )}
          <h4 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
            {sec.title}
            {sec.scenario && (
              <span className="rounded border border-rule px-1.5 text-xs font-normal text-muted">
                {t(copy, "report_scenario")}
              </span>
            )}
          </h4>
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
      note={<span className="block">{t(copy, "ahead_note")}</span>}
    >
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
    </Fold>
  );
}
