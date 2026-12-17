// Technical, chips and risk modules of the stock page's analysis tabs (server components), and
// the one-line summaries shown while they are folded.
// They state positions and past changes only; copy lives in copy_zh_tw.yaml (ui section).
import {
  BadgeCheck,
  Building2,
  Cpu,
  Factory,
  FlaskConical,
  Globe,
  Map as MapIcon,
  Network,
  PackagePlus,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";

import Collapsible from "@/components/Collapsible";
import Donut, { DONUT_COLORS, type DonutPart } from "@/components/Donut";
import { AmountBars, DivergingBars, ShareBar } from "@/components/MiniBars";
import { MoodTitle } from "@/components/Mood";
import RangeBar from "@/components/RangeBar";
import SimpleBars from "@/components/SimpleBars";
import StarNote, { BulbIcon } from "@/components/StarNote";
import { t } from "@/lib/data";
import { keyFigures } from "@/lib/report/keyFigures";
import {
  formatNumber,
  formatOneDecimal,
  formatPercent,
  formatPrice,
  formatSigned,
  formatSignedPercent,
} from "@/lib/format";
import type { CapexYear, ChipKind, Chips, CompanyReport, Copy, Credit, HolderKey, Holders, Risk, Stock, Stress, Technical } from "@/lib/types";

const KINDS: ChipKind[] = ["foreign", "trust", "dealer"];

/** How a module folds: the one-line summary, the fold labels and its ⓘ. */
export interface Fold {
  summary: string;
  labels: { more: string; less: string };
  info?: React.ReactNode;
  defaultOpen?: boolean;
}

function Row({
  label,
  value,
  note,
  mood,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  note?: React.ReactNode;
  /** the face beside the label and its reason underneath */
  mood?: { level: "green" | "yellow" | "red" | null | undefined; reason?: string };
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-rule py-2.5 last:border-b-0">
      <dt className="min-w-0 flex-1 text-sm text-ink-soft">
        {mood ? <MoodTitle title={label} level={mood.level} reason={mood.reason} /> : label}
        {note && <span className="mt-0.5 block text-xs text-muted">{note}</span>}
      </dt>
      <dd className="shrink-0 text-right text-sm font-medium tabular-nums text-ink">{value}</dd>
    </div>
  );
}

/** Red up, green down (Taiwan convention), always with the sign. */
function Signed({ value, text }: { value: number | null | undefined; text: string }) {
  const tone = !value ? "text-ink" : value > 0 ? "text-price-up" : "text-price-down";
  return <span className={tone}>{text}</span>;
}

export function netText(copy: Copy, lots: number | null | undefined): string {
  if (lots === null || lots === undefined) return t(copy, "overview_none");
  const r = Math.round(lots);
  if (r === 0) return t(copy, "net_flat");
  return t(copy, r > 0 ? "net_buy" : "net_sell", { lots: formatNumber(Math.abs(r), 0) });
}

// --- overview -------------------------------------------------------------------------------

/** One line per category (technical, chips, news, risk), shown while its module is folded. */
export function overviewSummaries(stock: Stock, copy: Copy, recentNews: number): Record<string, string> {
  const tech = stock.technical;
  const ma20 = tech?.ma.find((m) => m.days === 20);
  const r20 = tech?.returns["20"];
  const move =
    r20 === null || r20 === undefined
      ? ""
      : Math.abs(r20) < 0.0005
        ? t(copy, "move_flat")
        : t(copy, r20 > 0 ? "move_up" : "move_down", { pct: formatPercent(Math.abs(r20)) });
  const rows: { id: string; text: string }[] = [
    {
      id: "technical",
      text: ma20
        ? t(copy, "overview_technical", {
            side: t(copy, ma20.gap >= 0 ? "side_above" : "side_below"),
            gap: formatPercent(Math.abs(ma20.gap)),
            move,
          })
        : t(copy, "overview_none"),
    },
    {
      id: "chips",
      text: stock.chips
        ? t(copy, "overview_chips", {
            foreign: netText(copy, stock.chips.net.foreign["5"]),
            trust: netText(copy, stock.chips.net.trust["5"]),
          })
        : t(copy, "chips_empty"),
    },
    {
      id: "news",
      text: recentNews ? t(copy, "overview_news", { count: recentNews }) : t(copy, "overview_news_none"),
    },
    {
      id: "risk",
      text: stock.risk
        ? t(copy, "overview_risk", {
            drawdown: formatPercent(Math.abs(stock.risk.max_drawdown)),
            volatility: formatPercent(stock.risk.volatility),
          })
        : t(copy, "overview_none"),
    },
  ];
  return Object.fromEntries(rows.map((r) => [r.id, r.text]));
}

// --- technical ------------------------------------------------------------------------------

export function ReturnsPanel({ tech, copy, fold }: { tech: Technical; copy: Copy; fold: Fold }) {
  return (
    <Collapsible id="returns" title={t(copy, "tech_returns_title")} {...fold}>
      <DivergingBars
        label={t(copy, "tech_returns_title")}
        rows={Object.entries(tech.returns)
          .filter((e): e is [string, number] => e[1] !== null)
          .map(([d, r]) => ({ label: t(copy, `tech_return_${d}`), value: r, text: formatSignedPercent(r) }))}
      />
      <p className="mt-3 text-xs leading-relaxed text-muted">{t(copy, "tech_returns_note")}</p>
    </Collapsible>
  );
}

// --- chips ----------------------------------------------------------------------------------

const KIND_COLOR: Record<ChipKind, string> = {
  foreign: "var(--color-market)",
  trust: "var(--color-portfolio)",
  dealer: "var(--color-etf)",
};
const MARGIN_COLOR = "var(--color-stock)";

type BarSeries = { key: string; label: string; color: string; values: number[] };

/** Stacked daily bars in lots (positives up, negatives down) with the closing price on a second axis. */
function ChipsChart({
  title,
  dates,
  bars,
  prices,
  copy,
}: {
  title: string;
  dates: string[];
  bars: BarSeries[];
  prices: (number | null)[];
  copy: Copy;
}) {
  const n = dates.length;
  if (n < 2) return null;
  const W = 600;
  const H = 200;
  const PAD = 6;
  const max = Math.max(
    1,
    ...dates.map((_, i) => {
      let up = 0;
      let down = 0;
      for (const b of bars) {
        if (b.values[i] > 0) up += b.values[i];
        else down -= b.values[i];
      }
      return Math.max(up, down);
    }),
  );
  const y = (v: number) => H / 2 - (v / max) * (H / 2 - PAD);
  const slot = W / n;
  const bw = slot * 0.6;
  const cx = (i: number) => slot * (i + 0.5);
  const known = prices.filter((p): p is number => p !== null);
  const lo = known.length ? Math.min(...known) : 0;
  const hi = known.length ? Math.max(...known) : 0;
  const py = (v: number) => (hi > lo ? H - PAD - ((v - lo) / (hi - lo)) * (H - 2 * PAD) : H / 2);
  const pricePath = prices
    .map((p, i) => (p === null ? null : `${cx(i).toFixed(1)},${py(p).toFixed(1)}`))
    .reduce<string[]>((acc, pt) => {
      if (pt) acc.push(`${acc.length ? "L" : "M"}${pt}`);
      return acc;
    }, [])
    .join(" ");
  const pct = (yy: number) => `${((yy / H) * 100).toFixed(1)}%`;
  const lotTicks = [max, max / 2, 0, -max / 2, -max];
  const priceTicks = hi > lo ? [hi, (hi + lo) / 2, lo] : known.length ? [hi] : [];
  // keep the last date labelled and thin the rest so the labels fit a phone
  const step = Math.ceil(n / 7);
  return (
    <figure className="space-y-2">
      <figcaption className="text-sm font-semibold text-ink">{title}</figcaption>
      <div className="flex gap-2 text-xs tabular-nums text-muted">
        <div className="relative w-11 shrink-0" aria-hidden="true">
          {lotTicks.map((v, k) => (
            <span key={k} className="absolute right-0 -translate-y-1/2" style={{ top: pct(y(v)) }}>
              {formatNumber(v, 0)}
            </span>
          ))}
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-48 min-w-0 flex-1"
          preserveAspectRatio="none"
          role="img"
          aria-label={dates
            .map((d, i) => `${d} ${bars.map((b) => `${b.label} ${formatSigned(b.values[i])}`).join(" ")}`)
            .join("，")}
        >
          <line x1="0" x2={W} y1={y(0)} y2={y(0)} className="stroke-rule" vectorEffect="non-scaling-stroke" />
          {dates.map((d, i) => {
            let up = 0;
            let down = 0;
            return bars.map((b) => {
              const v = b.values[i];
              if (!v) return null;
              const from = v > 0 ? up : down;
              const to = from + v;
              if (v > 0) up = to;
              else down = to;
              return (
                <rect
                  key={`${d}-${b.key}`}
                  x={cx(i) - bw / 2}
                  y={Math.min(y(from), y(to))}
                  width={bw}
                  height={Math.abs(y(to) - y(from))}
                  fill={b.color}
                />
              );
            });
          })}
          {pricePath && (
            <path d={pricePath} fill="none" className="stroke-ink" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        <div className="relative w-11 shrink-0" aria-hidden="true">
          {priceTicks.map((v, k) => (
            <span key={k} className="absolute left-0 -translate-y-1/2" style={{ top: pct(py(v)) }}>
              {formatPrice(v)}
            </span>
          ))}
        </div>
      </div>
      <div className="flex gap-2 text-xs tabular-nums text-muted" aria-hidden="true">
        <span className="w-11 shrink-0 text-right">{t(copy, "chips_unit")}</span>
        <div className="flex min-w-0 flex-1">
          {dates.map((d, i) => (
            <span key={d} className="flex-1 text-center">
              {(n - 1 - i) % step === 0 ? d.slice(8) : ""}
            </span>
          ))}
        </div>
        <span className="w-11 shrink-0">{t(copy, "chips_price")}</span>
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-muted">
        {bars.map((b) => (
          <span key={b.key} className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: b.color }} aria-hidden="true" />
            {b.label}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <svg width="16" height="6" aria-hidden="true">
            <line x1="0" y1="3" x2="16" y2="3" className="stroke-ink" strokeWidth="2" />
          </svg>
          {t(copy, "chips_price")}
        </span>
      </div>
    </figure>
  );
}

type DailyColumn = { key: string; label: string; color?: string; values: (number | null)[]; signed: boolean };

/** One row per trading day, newest first; scrolls inside its own box. */
function DailyTable({ dates, columns, copy }: { dates: string[]; columns: DailyColumn[]; copy: Copy }) {
  const rows = dates.map((d, i) => ({ d, i })).reverse();
  return (
    <div className="max-h-80 overflow-y-auto rounded-xl bg-paper">
      <table className="w-full text-sm tabular-nums">
        <thead className="sticky top-0 bg-paper">
          <tr className="border-b border-rule text-xs text-muted">
            <th scope="col" className="px-3 py-2 text-left font-normal">
              {t(copy, "chips_date")}
            </th>
            {columns.map((c) => (
              <th key={c.key} scope="col" className="whitespace-nowrap px-2 py-2 text-right font-normal">
                {c.color && (
                  <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: c.color }} aria-hidden="true" />
                )}
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ d, i }) => (
            <tr key={d} className="border-b border-rule last:border-b-0">
              <th scope="row" className="px-3 py-2 text-left font-normal text-ink-soft">
                {`${d.slice(5, 7)}/${d.slice(8)}`}
              </th>
              {columns.map((c) => (
                <td key={c.key} className="px-2 py-2 text-right">
                  {c.signed ? (
                    <Signed value={c.values[i]} text={formatSigned(c.values[i])} />
                  ) : (
                    <span className="text-ink">{formatNumber(c.values[i], 0)}</span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ChipsPanel({
  chips,
  prices,
  copy,
  fold,
  view,
}: {
  chips: Chips | null | undefined;
  // closing price by date, for the price line on the charts
  prices: Record<string, number>;
  copy: Copy;
  fold: Fold;
  /** institutional net buying or margin balances: two modules of the chips tab */
  view: "inst" | "margin";
}) {
  const id = view === "inst" ? "chips" : "margin";
  const title = t(copy, view === "inst" ? "chips_view_inst" : "chips_view_margin");
  if (!chips)
    return (
      <Collapsible id={id} title={title} {...fold}>
        <p className="text-sm text-ink-soft">{t(copy, "chips_empty")}</p>
      </Collapsible>
    );
  const m = chips.margin;
  const streak = (n: number) =>
    n > 0 ? t(copy, "chips_streak_buy", { days: n }) : n < 0 ? t(copy, "chips_streak_sell", { days: -n }) : t(copy, "chips_streak_none");
  const s = chips.series;
  const dates = s.map((p) => p.date);
  const priceOf = (d: string) => prices[d] ?? null;
  const inst: BarSeries[] = KINDS.map((k) => ({
    key: k,
    label: t(copy, `chips_${k}`),
    color: KIND_COLOR[k],
    values: s.map((p) => p[k]),
  }));
  // daily margin change needs the day before, so the first day only seeds it
  const marginDays = s
    .map((p, i) => ({ p, prev: s[i - 1]?.margin }))
    .slice(1)
    .filter((r): r is { p: (typeof s)[number] & { margin: number }; prev: number } => r.p.margin !== null && r.prev != null);
  const marginDates = marginDays.map((r) => r.p.date);
  const marginChange = marginDays.map((r) => r.p.margin - r.prev);

  const instView = (
    <div className="space-y-5">
      <ChipsChart
        title={t(copy, "chips_chart_title", { days: dates.length })}
        dates={dates}
        bars={inst}
        prices={dates.map(priceOf)}
        copy={copy}
      />
      <DailyTable
        dates={dates}
        copy={copy}
        columns={[
          ...inst.map((b) => ({ key: b.key, label: b.label, color: b.color, values: b.values, signed: true })),
          {
            key: "total",
            label: t(copy, "chips_total"),
            values: s.map((p) => KINDS.reduce((sum, k) => sum + p[k], 0)),
            signed: true,
          },
        ]}
      />
      <div>
        <h3 className="text-sm font-semibold text-ink">{t(copy, "chips_inst_title")}</h3>
        <table className="mt-2 w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-rule text-xs text-muted">
              <th className="py-2 text-left font-normal" />
              <th className="py-2 text-right font-normal">{t(copy, "chips_5d")}</th>
              <th className="py-2 text-right font-normal">{t(copy, "chips_20d")}</th>
              <th className="hidden py-2 text-right font-normal sm:table-cell" />
            </tr>
          </thead>
          <tbody>
            {KINDS.map((k) => (
              <tr key={k} className="border-b border-rule last:border-b-0">
                <th scope="row" className="py-2.5 text-left font-normal text-ink-soft">
                  {t(copy, `chips_${k}`)}
                  <span className="block text-xs text-muted sm:hidden">{streak(chips.streak[k])}</span>
                </th>
                <td className="py-2.5 text-right">
                  <Signed value={chips.net[k]["5"]} text={formatSigned(chips.net[k]["5"])} />
                </td>
                <td className="py-2.5 text-right">
                  <Signed value={chips.net[k]["20"]} text={formatSigned(chips.net[k]["20"])} />
                </td>
                <td className="hidden py-2.5 text-right text-xs text-muted sm:table-cell">{streak(chips.streak[k])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const marginView = m && (
    <div className="space-y-5">
      <ChipsChart
        title={t(copy, "chips_margin_chart_title", { days: marginDates.length })}
        dates={marginDates}
        bars={[{ key: "margin", label: t(copy, "chips_margin_change_label"), color: MARGIN_COLOR, values: marginChange }]}
        prices={marginDates.map(priceOf)}
        copy={copy}
      />
      {marginDates.length > 0 && (
        <DailyTable
          dates={marginDates}
          copy={copy}
          columns={[
            { key: "balance", label: t(copy, "chips_margin_balance"), values: marginDays.map((r) => r.p.margin), signed: false },
            { key: "change", label: t(copy, "chips_margin_change"), values: marginChange, signed: true },
          ]}
        />
      )}
      <div>
        <h3 className="text-sm font-semibold text-ink">{t(copy, "chips_margin_title")}</h3>
        <dl>
          <Row
            label={t(copy, "chips_margin_balance")}
            note={t(copy, "chips_change_5d", { change: formatSigned(m.change["5"]) })}
            value={t(copy, "chips_lots", { lots: formatNumber(m.balance, 0) })}
          />
          <Row
            label={t(copy, "chips_short_balance")}
            note={t(copy, "chips_change_5d", { change: formatSigned(m.short_change["5"]) })}
            value={t(copy, "chips_lots", { lots: formatNumber(m.short, 0) })}
          />
          {m.usage !== null && <Row label={t(copy, "chips_margin_usage")} value={formatPercent(m.usage)} />}
        </dl>
      </div>
    </div>
  );

  if (view === "margin" && !marginView) return null;
  return (
    <Collapsible
      id={id}
      title={title}
      {...fold}
      addon={
        <StarNote label={t(copy, "source_note_label")}>
          <span className="block">{t(copy, "chips_note", { date: chips.date })}</span>
        </StarNote>
      }
    >
      {view === "inst" ? instView : marginView}
    </Collapsible>
  );
}

// --- holder distribution ------------------------------------------------------------------

const HOLDER_COLOR: Record<HolderKey | "other", string> = {
  foreign: "var(--color-market)",
  directors: "var(--color-gold)",
  margin: "var(--color-stock)",
  short: "var(--color-etf)",
  other: "var(--color-rule)",
};

/** Donut of who holds the issued shares, with lots, share of capital and the recent change. */
export function HoldersPanel({ holders, chips, copy, fold }: { holders: Holders | null | undefined; chips: Chips | null | undefined; copy: Copy; fold: Fold }) {
  if (!holders)
    return (
      <Collapsible id="holders" title={t(copy, "holders_title")} {...fold}>
        <p className="text-sm text-ink-soft">{t(copy, "holders_empty")}</p>
      </Collapsible>
    );
  const parts = [
    ...holders.slices.map((s) => ({ key: s.key as HolderKey | "other", ratio: s.ratio })),
    { key: "other" as const, ratio: holders.other_ratio },
  ];
  // donut arcs as dashes on one circle (circumference 100)
  let offset = 25;
  const arcs = parts.map((p) => {
    const len = Math.max(0, p.ratio * 100);
    const arc = { ...p, len, offset };
    offset -= len;
    return arc;
  });
  const directors = holders.slices.find((s) => s.key === "directors");
  const chipsDate = holders.slices.find((s) => s.key === "margin")?.date ?? chips?.date ?? "—";
  return (
    <Collapsible
      id="holders"
      title={t(copy, "holders_title")}
      {...fold}
      addon={
        <StarNote label={t(copy, "source_note_label")}>
          <span className="block">
            {t(copy, "holders_note", { date: holders.date, month: directors?.date ?? "—", chips_date: chipsDate })}
          </span>
        </StarNote>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <svg viewBox="0 0 42 42" className="size-40 shrink-0" role="img" aria-label={t(copy, "holders_aria")}>
            {arcs.map((a) => (
              <circle
                key={a.key}
                cx="21"
                cy="21"
                r="15.9155"
                fill="none"
                stroke={HOLDER_COLOR[a.key]}
                strokeWidth="6"
                strokeDasharray={`${a.len} ${100 - a.len}`}
                strokeDashoffset={a.offset}
              />
            ))}
          </svg>
          <ul className="grid w-full grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
            {parts.map((p) => (
              <li key={p.key} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-ink-soft">
                  <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: HOLDER_COLOR[p.key] }} />
                  {t(copy, `holders_${p.key}`)}
                </span>
                <span className="tabular-nums text-ink">{formatPercent(p.ratio)}</span>
              </li>
            ))}
          </ul>
        </div>
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-rule text-xs text-muted">
              <th className="py-2 text-left font-normal" />
              <th className="py-2 text-right font-normal">{t(copy, "holders_col_lots")}</th>
              <th className="py-2 text-right font-normal">{t(copy, "holders_col_ratio")}</th>
              <th className="py-2 text-right font-normal">{t(copy, "holders_col_change")}</th>
            </tr>
          </thead>
          <tbody>
            {holders.slices.map((s) => (
              <tr key={s.key} className="border-b border-rule last:border-b-0">
                <th scope="row" className="py-2.5 text-left font-normal text-ink-soft">
                  {t(copy, `holders_${s.key}`)}
                  {s.key === "directors" && <span className="block text-xs text-muted">{t(copy, "holders_month_change")}</span>}
                </th>
                <td className="py-2.5 text-right text-ink">{formatNumber(s.lots, 0)}</td>
                <td className="py-2.5 text-right text-ink">{formatPercent(s.ratio)}</td>
                <td className="py-2.5 text-right">
                  {s.change_lots === null ? "—" : <Signed value={s.change_lots} text={formatSigned(Math.round(s.change_lots))} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="rounded-xl bg-paper px-4 py-3">
          <h3 className="text-sm font-semibold text-ink">{t(copy, "holders_flows_title")}</h3>
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">{t(copy, "holders_flows_body", { days: holders.change_days })}</p>
          <dl className="mt-2 grid grid-cols-2 gap-3 text-sm tabular-nums">
            {(["trust", "dealer"] as const).map((k) => (
              <div key={k} className="flex justify-between">
                <dt className="text-ink-soft">{t(copy, `chips_${k}`)}</dt>
                <dd>{holders.flows[k] === null ? "—" : <Signed value={holders.flows[k]} text={formatSigned(holders.flows[k]!)} />}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Collapsible>
  );
}

// --- annual report ------------------------------------------------------------------------

const REPORT_FIELDS = {
  position: ["business", "products", "market", "ai_role", "advantages", "disadvantages", "transformation"],
  outlook: ["rnd", "new_products", "capacity", "plans"],
} as const;

/** 市場定位 or 研發擴產: the annual report's own statements, summarized by AI and checked. */
export function CompanyReportPanel({
  report,
  kind,
  group,
  capex,
  copy,
  fold,
}: {
  report: CompanyReport | null | undefined;
  kind: "position" | "outlook";
  /** 研發擴產: capital spending by year, drawn above the report's statements */
  capex?: CapexYear[] | null;
  /** the site's supply-chain group, shown with the market position */
  group?: string | null;
  copy: Copy;
  fold: Fold;
}) {
  const id = kind === "position" ? "position" : "outlook";
  const title = t(copy, kind === "position" ? "position_title" : "outlook_title");
  const chart = kind === "outlook" && capex && capex.length > 0 ? <CapexChart rows={capex} copy={copy} /> : null;
  if (!report)
    return (
      <Collapsible id={id} title={title} {...fold}>
        <div className="space-y-4">
          {chart}
          <p className="text-sm text-ink-soft">{t(copy, "cr_pending")}</p>
        </div>
      </Collapsible>
    );
  const data = report[kind] as Record<string, string[]>;
  return (
    <Collapsible id={id} title={title} {...fold}>
      <div className="space-y-4">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-relaxed text-muted">
          <span className="rounded-full bg-brand/10 px-2 py-0.5 font-semibold text-brand">{t(copy, "cr_badge")}</span>
          {kind === "outlook" && t(copy, "cr_source", { year: report.report_year })}
          <a href={report.source_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
            {t(copy, "cr_source_link")} ↗
          </a>
        </p>
        {kind === "position" && group && (
          <p className="flex items-center gap-2 rounded-xl bg-paper px-3 py-2.5 text-sm">
            <span className="flex size-7 items-center justify-center rounded-lg bg-brand/10 text-brand" aria-hidden="true">
              <Network size={16} />
            </span>
            <span className="text-muted">{t(copy, "cr_group")}</span>
            <span className="font-semibold text-ink">{group}</span>
          </p>
        )}
        {kind === "position" && report.product_mix && <ProductMix mix={report.product_mix} copy={copy} />}
        {kind === "position" && (
          <div className="grid gap-3 sm:grid-cols-2">
            {REPORT_FIELDS.position.map((f) =>
              (f === "products" && report.product_mix) || !data[f]?.length ? null : (
                <ReportCard key={f} field={f} lines={data[f]} copy={copy} />
              ),
            )}
          </div>
        )}
        {kind === "outlook" && <KeyFigureTiles data={data} capex={capex ?? null} copy={copy} />}
        {kind === "outlook" && chart}
        {kind === "outlook" && (
          <div className="grid gap-3 sm:grid-cols-2">
            {REPORT_FIELDS.outlook.map((f) => (data[f]?.length ? <ReportCard key={f} field={f} lines={data[f]} copy={copy} /> : null))}
          </div>
        )}
        {kind === "outlook" && (
          <StarNote label={t(copy, "cr_note_label")}>
            <span className="block">{t(copy, "cr_outlook_prefix_note")}</span>
            <span className="block">{t(copy, "cr_note")}</span>
          </StarNote>
        )}
      </div>
    </Collapsible>
  );
}

const REPORT_ICON = {
  rnd: FlaskConical,
  new_products: PackagePlus,
  capacity: Factory,
  plans: MapIcon,
  business: Building2,
  products: PackagePlus,
  market: Globe,
  ai_role: Cpu,
  advantages: BadgeCheck,
  disadvantages: TriangleAlert,
  transformation: RefreshCw,
} as const;
const REPORT_TONE: Record<keyof typeof REPORT_ICON, string> = {
  rnd: "text-etf bg-etf/10",
  new_products: "text-market bg-market/10",
  capacity: "text-portfolio bg-portfolio/10",
  plans: "text-stock bg-stock/10",
  business: "text-brand bg-brand/10",
  products: "text-market bg-market/10",
  market: "text-etf bg-etf/10",
  ai_role: "text-portfolio bg-portfolio/10",
  advantages: "text-good bg-good/10",
  disadvantages: "text-fair bg-fair/10",
  transformation: "text-stock bg-stock/10",
};

/** 研發擴產: tiles on top: the report's R&D share of revenue and patent total (quoted as written),
 * and the latest full year's capex share of revenue. */
function KeyFigureTiles({ data, capex, copy }: { data: Record<string, string[]>; capex: CapexYear[] | null; copy: Copy }) {
  const figs = keyFigures(data);
  const full = (capex ?? []).filter((r) => r.quarters === 4 && r.capex_to_revenue !== null);
  const cr = full[full.length - 1];
  const tiles = [
    ...figs.map((f) => ({ key: f.key, label: t(copy, `cr_fig_${f.key}`), value: f.value, sub: t(copy, "cr_fig_from_report"), title: f.source })),
    ...(cr ? [{ key: "capex_ratio", label: t(copy, "cr_fig_capex_ratio"), value: formatPercent(cr.capex_to_revenue), sub: String(cr.year), title: undefined }] : []),
  ];
  if (!tiles.length) return null;
  return (
    <div className="grid grid-cols-3 gap-2">
      {tiles.map((x) => (
        <div key={x.key} className="min-w-0 rounded-xl bg-paper p-3" title={x.title}>
          <p className="line-clamp-2 text-xs leading-snug text-muted">{x.label}</p>
          <p className="mt-1 font-display text-xl font-semibold tabular-nums text-ink">{x.value}</p>
          <p className="text-[11px] text-muted">{x.sub}</p>
        </div>
      ))}
    </div>
  );
}

/** One 市場定位 or 研發擴產 topic as a card: icon, title, the first statement; the rest under 更多. */
function ReportCard({ field, lines, copy }: { field: keyof typeof REPORT_ICON; lines: string[]; copy: Copy }) {
  const Icon = REPORT_ICON[field];
  return (
    <div className="rounded-xl bg-paper p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <span className={`flex size-7 items-center justify-center rounded-lg ${REPORT_TONE[field]}`} aria-hidden="true">
          <Icon size={16} />
        </span>
        {t(copy, `cr_${field}`)}
      </h3>
      <p className="mt-2 text-[15px] leading-relaxed text-ink">{plain(lines[0])}</p>
      {lines.length > 1 && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer select-none text-xs text-brand">{t(copy, "cr_more", { count: lines.length - 1 })}</summary>
          <ul className="mt-1 space-y-1.5 leading-relaxed text-ink-soft">
            {lines.slice(1).map((line) => (
              <li key={line} className="border-l-2 border-rule pl-2.5">
                {plain(line)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Statements all start 「公司表示，」: shown once in the ★ note instead of on every line. */
function plain(line: string): string {
  return line.replace(/^公司表示[，,：:]\s*/, "");
}

const yiShort = (v: number) => (Math.abs(v) >= 1e8 ? formatNumber(v / 1e8, 0) : formatOneDecimal(v / 1e8));

/** 研發擴產: capex against depreciation by year (億元), and capex as a share of revenue. */
function CapexChart({ rows, copy }: { rows: CapexYear[]; copy: Copy }) {
  const cats = rows.map((r) => (r.quarters < 4 ? t(copy, "cr_capex_partial", { year: r.year, q: r.quarters }) : String(r.year)));
  const last = rows[rows.length - 1];
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-ink">{t(copy, "cr_capex_title")}</h3>
      <SimpleBars
        categories={cats}
        series={[
          { name: t(copy, "cr_capex"), color: "var(--color-portfolio)", values: rows.map((r) => r.capex) },
          { name: t(copy, "cr_depreciation"), color: "var(--color-market)", values: rows.map((r) => r.depreciation) },
        ]}
        format={yiShort}
        label={t(copy, "cr_capex_aria")}
      />
      <p className="text-xs tabular-nums text-muted">
        {last.capex_to_revenue !== null &&
          t(copy, "cr_capex_ratio", { year: cats[cats.length - 1], ratio: formatPercent(last.capex_to_revenue) })}
        {last.quarters < 4 && <span className="ml-1">{t(copy, "cr_capex_partial_note", { year: last.year, q: last.quarters })}</span>}
      </p>
      <StarNote label={t(copy, "cr_note_label")}>
        <span className="block">{t(copy, "cr_capex_source")}</span>
      </StarNote>
    </section>
  );
}

/** 主要產品 as a donut of the report's own 營業比重; the part the report does not list is shown as such. */
function ProductMix({ mix, copy }: { mix: NonNullable<CompanyReport["product_mix"]>; copy: Copy }) {
  const parts: DonutPart[] = mix.items.map((it, i) => ({
    key: `${i}`,
    label: it.name,
    ratio: it.share / 100,
    color: DONUT_COLORS[i % DONUT_COLORS.length],
  }));
  const rest = 100 - mix.items.reduce((sum, it) => sum + it.share, 0);
  if (rest >= 0.5) parts.push({ key: "rest", label: t(copy, "cr_mix_rest"), ratio: rest / 100, color: "var(--color-rule)" });
  return (
    <div>
      <h3 className="text-sm font-semibold text-ink">{t(copy, "cr_products")}</h3>
      <p className="mb-2 mt-0.5 text-xs text-muted">
        {mix.year ? t(copy, "cr_mix_caption", { year: /年(度)?$/.test(mix.year) ? mix.year : `${mix.year}年` }) : t(copy, "cr_mix_caption_no_year")}
      </p>
      <Donut parts={parts} label={t(copy, "cr_mix_aria")} />
    </div>
  );
}

// --- risk -----------------------------------------------------------------------------------

/** Financial risk: the safety and cash-quality health items, and any data warnings. */
export function FinanceRiskPanel({ stock, copy, fold }: { stock: Stock; copy: Copy; fold: Fold }) {
  const finance = stock.health.filter((h) => h.dimension === "safety" || h.dimension === "quality");
  return (
    <Collapsible id="risk" title={t(copy, "risk_finance_title")} {...fold}>
      <div className="space-y-3">
        {finance.length > 0 ? (
          <dl>
            {finance.map((h) => (
              <div key={h.dimension} className="border-b border-rule py-2.5 last:border-b-0">
                <dt>
                  <MoodTitle title={h.title} level={h.mood} />
                </dt>
                <dd className="mt-0.5 text-sm text-ink">{h.text}</dd>
                {h.peer_text && <dd className="mt-0.5 text-xs text-muted">{h.peer_text}</dd>}
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-sm text-ink-soft">{stock.unsupported_reason ?? t(copy, "overview_none")}</p>
        )}
        {stock.warnings.map((w) => (
          <p key={w} className="text-sm text-ink-soft">
            {w}
          </p>
        ))}
      </div>
    </Collapsible>
  );
}

/** NT$ amount in 億元 (signed). */
function yi(v: number): string {
  return `${formatNumber(v / 1e8, 0)} 億元`;
}

/** One credit figure's face and reason (thresholds.yaml risk.credit). */
function moodNote(credit: Credit, key: keyof NonNullable<Credit["moods"]>, copy: Copy) {
  const level = credit.moods?.[key];
  return level ? { level, reason: t(copy, `credit_mood_${key}_${level}`) } : undefined;
}

export function CreditPanel({ credit, copy, fold }: { credit: Credit | null | undefined; copy: Copy; fold: Fold }) {
  return (
    <Collapsible id="credit" title={t(copy, "risk_credit_title")} {...fold}>
      {!credit ? (
        <p className="text-sm text-ink-soft">{t(copy, "overview_none")}</p>
      ) : (
        <div className="space-y-4">
          <AmountBars
            label={t(copy, "risk_credit_chart")}
            rows={[
              { label: t(copy, "risk_credit_bar_cash"), value: credit.cash, text: yi(credit.cash), color: "var(--color-market)" },
              { label: t(copy, "risk_credit_bar_short"), value: credit.short_borrowings, text: yi(credit.short_borrowings), color: "var(--color-portfolio)" },
              { label: t(copy, "risk_credit_bar_all"), value: credit.borrowings, text: yi(credit.borrowings), color: "var(--color-portfolio)" },
            ]}
          />
          <dl>
            <Row
              label={t(copy, "risk_credit_ratio")}
              note={<ShareBar value={credit.borrowing_ratio} marks={[0.2, 0.4]} scale={0.6} label={t(copy, "risk_credit_ratio_bar")} />}
              mood={moodNote(credit, "borrowing_ratio", copy)}
              value={formatPercent(credit.borrowing_ratio)}
            />
            <Row
              label={t(copy, "risk_credit_cash")}
              mood={moodNote(credit, "cash_to_short", copy)}
              value={credit.cash_to_short === null ? t(copy, "risk_credit_cash_none") : `${formatOneDecimal(credit.cash_to_short)} 倍`}
            />
            <Row label={t(copy, "risk_credit_net")} mood={moodNote(credit, "net_cash", copy)} value={yi(credit.net_cash)} />
          </dl>
          <p className="text-xs leading-relaxed text-muted">{t(copy, "risk_credit_note", { period: credit.period })}</p>
        </div>
      )}
    </Collapsible>
  );
}

/** 壓力測試: distance from the one-year high, beta against TAIEX, and the one-year range. */
export function StressPanel({ risk, stress, copy, fold }: { risk: Risk | null | undefined; stress: Stress | null | undefined; copy: Copy; fold: Fold }) {
  const hasRange = risk?.high != null && risk.low != null && risk.last != null;
  return (
    <Collapsible id="stress" title={t(copy, "risk_stress_title")} {...fold}>
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-paper px-4 py-3">
            <p className="text-sm text-ink-soft">{t(copy, "risk_current")}</p>
            <p className="mt-1 font-display text-[28px] font-semibold leading-tight tabular-nums text-ink">
              {risk ? formatSignedPercent(risk.current_drawdown) : "—"}
            </p>
          </div>
          <div className="rounded-xl bg-paper px-4 py-3">
            <p className="flex items-center gap-1 text-sm text-ink-soft">
              {t(copy, "risk_beta")}
              <StarNote label={t(copy, "risk_beta_tip_label")} icon={<BulbIcon />}>
                <p>{t(copy, "risk_beta_note")}</p>
                <p className="text-muted">{t(copy, "risk_note")}</p>
              </StarNote>
            </p>
            <p className="mt-1 font-display text-[28px] font-semibold leading-tight tabular-nums text-ink">
              {stress?.beta != null ? formatNumber(stress.beta, 2) : "—"}
            </p>
          </div>
        </div>
        {hasRange && (
          <div>
            <h3 className="text-sm font-semibold text-ink">{t(copy, "risk_range_title")}</h3>
            <RangeBar
              low={risk!.low!}
              high={risk!.high!}
              current={risk!.last!}
              text={{ low: formatPrice(risk!.low!), high: formatPrice(risk!.high!), current: formatPrice(risk!.last!) }}
              labels={{ low: t(copy, "risk_range_low"), high: t(copy, "risk_range_high"), now: t(copy, "risk_range_now") }}
            />
            <p className="mt-1 flex justify-between text-xs tabular-nums text-muted">
              <span>{risk!.low_date}</span>
              <span>{risk!.high_date}</span>
            </p>
          </div>
        )}
      </div>
    </Collapsible>
  );
}
