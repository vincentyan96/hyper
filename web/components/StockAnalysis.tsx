// Overview, technical, chips and risk panels of the stock page's analysis tabs (server components).
// They state positions and past changes only; copy lives in copy_zh_tw.yaml (ui section).
import GlassCard from "@/components/GlassCard";
import RangeBar from "@/components/RangeBar";
import Tabs from "@/components/Tabs";
import { t } from "@/lib/data";
import {
  formatNumber,
  formatOneDecimal,
  formatPercent,
  formatPrice,
  formatSigned,
  formatSignedPercent,
} from "@/lib/format";
import type { ChipKind, Chips, Copy, Risk, Stock, Technical } from "@/lib/types";

const KINDS: ChipKind[] = ["foreign", "trust", "dealer"];

function Title({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-lg font-semibold text-ink">
      {children}
    </h2>
  );
}

function Row({ label, value, note }: { label: React.ReactNode; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-rule py-2.5 last:border-b-0">
      <dt className="text-sm text-ink-soft">
        {label}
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

export function OverviewPanel({ stock, copy, recentNews }: { stock: Stock; copy: Copy; recentNews: number }) {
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
    { id: "fundamental", text: stock.valuation.summary },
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
  return (
    <GlassCard aria-labelledby="overview">
      <Title id="overview">{t(copy, "overview_title")}</Title>
      <p className="mt-1 text-sm text-muted">{t(copy, "overview_intro")}</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {rows.map((r) => (
          <li key={r.id}>
            <a
              href={`#tab-${r.id}`}
              className="block h-full rounded-xl bg-paper px-4 py-3 transition-colors hover:bg-rule/60"
            >
              <span className="text-xs font-semibold text-stock">{t(copy, `tab_${r.id}`)}</span>
              <span className="mt-1 block text-sm leading-relaxed text-ink">{r.text}</span>
            </a>
          </li>
        ))}
      </ul>
    </GlassCard>
  );
}

// --- technical ------------------------------------------------------------------------------

function PriceChart({ tech, copy }: { tech: Technical; copy: Copy }) {
  const s = tech.series;
  if (s.length < 2) return null;
  const W = 600;
  const H = 180;
  const vals = s.flatMap((p) => [p.close, p.ma20, p.ma60]).filter((v): v is number => v !== null);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const x = (i: number) => (i / (s.length - 1)) * W;
  const y = (v: number) => (hi > lo ? H - ((v - lo) / (hi - lo)) * (H - 8) - 4 : H / 2);
  const path = (key: "close" | "ma20" | "ma60") =>
    s
      .map((p, i) => (p[key] === null ? null : `${x(i).toFixed(1)},${y(p[key] as number).toFixed(1)}`))
      .reduce<string[]>((acc, pt) => {
        if (pt) acc.push(`${acc.length ? "L" : "M"}${pt}`);
        return acc;
      }, [])
      .join(" ");
  const lines = [
    { key: "close" as const, cls: "stroke-ink", w: 2, label: t(copy, "tech_chart_close") },
    { key: "ma20" as const, cls: "stroke-brand", w: 1.5, label: t(copy, "tech_chart_ma20"), dash: "" },
    { key: "ma60" as const, cls: "stroke-muted", w: 1.5, label: t(copy, "tech_chart_ma60"), dash: "4 3" },
  ];
  return (
    <figure className="space-y-2">
      <figcaption className="text-sm font-semibold text-ink">
        {t(copy, "tech_chart_title", { days: s.length })}
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-44 w-full"
        preserveAspectRatio="none"
        role="img"
        aria-label={`${s[0].date}–${s[s.length - 1].date} ${formatPrice(lo)}–${formatPrice(hi)}`}
      >
        {lines.map((l) => (
          <path
            key={l.key}
            d={path(l.key)}
            fill="none"
            className={l.cls}
            strokeWidth={l.w}
            strokeDasharray={l.dash}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <div className="flex justify-between text-xs tabular-nums text-muted">
        <span>{s[0].date}</span>
        <span>{s[s.length - 1].date}</span>
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-muted">
        <span className="contents">
          {lines.map((l) => (
            <span key={l.key} className="flex items-center gap-1">
              <svg width="16" height="6" aria-hidden="true">
                <line x1="0" y1="3" x2="16" y2="3" className={l.cls} strokeWidth="2" strokeDasharray={l.dash} />
              </svg>
              {l.label}
            </span>
          ))}
        </span>
      </div>
    </figure>
  );
}

export function TechnicalPanel({ tech, copy, children }: { tech: Technical; copy: Copy; children?: React.ReactNode }) {
  return (
    <>
      <GlassCard aria-labelledby="technical" className="space-y-5">
        <Title id="technical">{t(copy, "tech_title")}</Title>
        <PriceChart tech={tech} copy={copy} />
        <div>
          <h3 className="text-sm font-semibold text-ink">{t(copy, "tech_ma_title")}</h3>
          <dl>
            {tech.ma.map((m) => (
              <Row
                key={m.days}
                label={t(copy, "tech_ma_row", { days: m.days })}
                note={t(copy, m.gap >= 0 ? "tech_ma_gap_above" : "tech_ma_gap_below", {
                  gap: formatPercent(Math.abs(m.gap)),
                })}
                value={formatPrice(m.value)}
              />
            ))}
          </dl>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-ink">{t(copy, "tech_returns_title")}</h3>
          <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-4">
            {Object.entries(tech.returns).map(([d, r]) => (
              <Row key={d} label={t(copy, `tech_return_${d}`)} value={<Signed value={r} text={formatSignedPercent(r)} />} />
            ))}
          </dl>
        </div>
        <div className="space-y-1 text-sm text-ink-soft">
          <h3 className="font-semibold text-ink">{t(copy, "tech_volume_title")}</h3>
          {tech.volume_lots !== null && tech.volume_ratio !== null && (
            <p>
              {t(copy, "tech_volume_text", {
                lots: formatNumber(tech.volume_lots, 0),
                ratio: formatOneDecimal(tech.volume_ratio),
              })}
            </p>
          )}
          {tech.amplitude !== null && <p>{t(copy, "tech_amplitude", { pct: formatPercent(tech.amplitude) })}</p>}
        </div>
        <div>
          <h3 className="text-sm font-semibold text-ink">{t(copy, "tech_range_title")}</h3>
          <RangeBar
            low={tech.year_low}
            high={tech.year_high}
            current={tech.close}
            text={{ low: formatPrice(tech.year_low), high: formatPrice(tech.year_high), current: formatPrice(tech.close) }}
            labels={{ low: t(copy, "tech_range_low"), high: t(copy, "tech_range_high"), now: t(copy, "tech_range_now") }}
          />
        </div>
        <p className="text-xs leading-relaxed text-muted">{t(copy, "tech_note")}</p>
      </GlassCard>
      {children}
    </>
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
}: {
  chips: Chips | null | undefined;
  // closing price by date, for the price line on the charts
  prices: Record<string, number>;
  copy: Copy;
}) {
  if (!chips)
    return (
      <GlassCard aria-labelledby="chips">
        <Title id="chips">{t(copy, "chips_title")}</Title>
        <p className="mt-2 text-sm text-ink-soft">{t(copy, "chips_empty")}</p>
      </GlassCard>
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

  return (
    <GlassCard aria-labelledby="chips" className="space-y-5">
      <Title id="chips">{t(copy, "chips_title")}</Title>
      {marginView ? (
        <Tabs labels={[t(copy, "chips_view_inst"), t(copy, "chips_view_margin")]}>
          {instView}
          {marginView}
        </Tabs>
      ) : (
        instView
      )}
      <p className="text-xs leading-relaxed text-muted">{t(copy, "chips_note", { date: chips.date })}</p>
    </GlassCard>
  );
}

// --- risk -----------------------------------------------------------------------------------

export function RiskPanel({ risk, stock, copy }: { risk: Risk | null | undefined; stock: Stock; copy: Copy }) {
  const finance = stock.health.filter((h) => h.dimension === "safety" || h.dimension === "quality");
  const m = stock.chips?.margin;
  return (
    <GlassCard aria-labelledby="risk" className="space-y-5">
      <Title id="risk">{t(copy, "risk_title")}</Title>
      {risk && (
        <div>
          <h3 className="text-sm font-semibold text-ink">{t(copy, "risk_price_title")}</h3>
          <dl>
            <Row label={t(copy, "risk_volatility")} note={t(copy, "risk_volatility_note")} value={formatPercent(risk.volatility)} />
            <Row
              label={t(copy, "risk_drawdown")}
              note={t(copy, "risk_drawdown_note", { from: risk.drawdown_from, to: risk.drawdown_to })}
              value={formatSignedPercent(risk.max_drawdown)}
            />
            <Row label={t(copy, "risk_current")} value={formatSignedPercent(risk.current_drawdown)} />
            <Row
              label={t(copy, "risk_worst_day")}
              note={t(copy, "risk_worst_day_note", { date: risk.worst_day_date })}
              value={formatSignedPercent(risk.worst_day)}
            />
          </dl>
        </div>
      )}
      {finance.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-ink">{t(copy, "risk_finance_title")}</h3>
          <dl>
            {finance.map((h) => (
              <div key={h.dimension} className="border-b border-rule py-2.5 last:border-b-0">
                <dt className="text-sm text-ink-soft">{h.title}</dt>
                <dd className="mt-0.5 text-sm text-ink">{h.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {m && m.usage !== null && (
        <div>
          <h3 className="text-sm font-semibold text-ink">{t(copy, "risk_margin_title")}</h3>
          <p className="mt-1 text-sm text-ink-soft">
            {t(copy, "risk_margin_text", { usage: formatPercent(m.usage), change: formatSigned(m.change["5"]) })}
          </p>
        </div>
      )}
      {stock.warnings.map((w) => (
        <p key={w} className="text-sm text-ink-soft">
          {w}
        </p>
      ))}
      <p className="text-xs leading-relaxed text-muted">{t(copy, "risk_note")}</p>
    </GlassCard>
  );
}
