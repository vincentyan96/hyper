import Change from "@/components/Change";
import Mood from "@/components/Mood";
import RangeBar from "@/components/RangeBar";
import Tabs from "@/components/Tabs";
import { SIGNAL_FILL } from "@/lib/cycle";
import { getCopy, t } from "@/lib/data";
import {
  formatNumber,
  formatOneDecimal,
  formatPercent,
  formatSignedPercent,
} from "@/lib/format";
import { mood } from "@/lib/status/moodRules";
import type {
  MarketDoc,
  MarketReport,
  WeekChange,
} from "@/lib/types";

// The daily report and this week's events as tiles and bars, read at a glance. Every number
// is the same one the report sentences state (pipeline compute/market_report.py, market_facts.py).
// Signed amounts use the price colours (red up / more, green down / less); a missing number is left out.

const copy = getCopy();
const CELL = "min-w-0 space-y-1 rounded-xl bg-paper p-3";

const md = (iso: string) =>
  `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
const yi = (v: number) => formatOneDecimal(v / 1e8);
const signedYi = (v: number) => `${v > 0 ? "+" : ""}${yi(v)}`;
const signedInt = (v: number) => `${v > 0 ? "+" : ""}${formatNumber(v, 0)}`;

/** price colour for a signed number: red above zero, green below */
export const signTone = (v: number) =>
  v > 0 ? "text-price-up" : v < 0 ? "text-price-down" : "text-price-flat";
export const signBar = (v: number) =>
  v >= 0 ? "bg-price-up" : "bg-price-down";

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[17px] font-semibold text-ink">{children}</h3>
  );
}

// tile label with the mood face on the right
function CellHead({ label, face }: { label: string; face?: React.ReactNode }) {
  return (
    <p className="flex items-center justify-between gap-2 text-xs text-muted">
      <span className="truncate">{label}</span>
      {face}
    </p>
  );
}

function Pct({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return null;
  return <Change value={value} text={formatPercent(Math.abs(value))} />;
}

// Period choice under the day's numbers: one period at a time (5 / 10 / 20 / 30 / 60 days)
const DIGEST_DAYS = [5, 10, 20, 30, 60];

function PeriodPick({
  changes,
}: {
  changes: { days: number; change: number }[] | undefined;
}) {
  const items = DIGEST_DAYS.map((d) => changes?.find((c) => c.days === d)).filter(
    (c): c is { days: number; change: number } => c !== undefined,
  );
  if (!items.length) return null;
  return (
    <Tabs labels={items.map((c) => t(copy, "digest_days", { days: c.days }))}>
      {items.map((c) => (
        <p
          key={c.days}
          className={`text-center text-lg font-semibold tabular-nums ${signTone(c.change)}`}
        >
          <span aria-hidden="true">
            {c.change > 0 ? "▲" : c.change < 0 ? "▼" : "—"}
          </span>
          {formatPercent(Math.abs(c.change))}
        </p>
      ))}
    </Tabs>
  );
}

// one-year low / high / now line, the same for TAIEX and TPEx
function YearRange({ low, high, current }: { low: number; high: number; current: number }) {
  return (
    <RangeBar
      low={low}
      high={high}
      current={current}
      text={{
        low: formatNumber(low, 0),
        high: formatNumber(high, 0),
        current: formatNumber(current, 0),
      }}
      labels={{
        low: t(copy, "tech_range_low"),
        high: t(copy, "tech_range_high"),
        now: t(copy, "tech_range_now"),
      }}
    />
  );
}

function TaiwanBlock({ market }: { market: MarketDoc }) {
  const idx = market.index;
  if (!idx) return null;
  const tp = market.tpex;
  return (
    <div className="space-y-3 rounded-xl bg-paper p-4">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <p className="text-xs text-muted">{t(copy, "digest_taiex")}</p>
          <p className="font-display text-[28px] font-semibold leading-tight tabular-nums text-ink">
            {formatNumber(idx.close)}
          </p>
        </div>
        <div className="space-y-1 text-right">
          <Pct value={idx.change_pct} />
          {idx.change !== null && (
            <p
              className={`text-xs tabular-nums ${signTone(idx.change)}`}
            >
              {t(copy, "digest_points", {
                points: signedInt(Math.round(idx.change)),
              })}
            </p>
          )}
        </div>
      </div>
      {idx.ytd !== null && (
        <p className="text-sm text-ink-soft">
          {t(copy, "digest_ytd", { pct: formatSignedPercent(idx.ytd) })}
        </p>
      )}
      <PeriodPick changes={market.periods?.items} />
      <YearRange low={idx.low_52w} high={idx.high_52w} current={idx.close} />
      {tp && (
        <div className="space-y-3 border-t border-rule pt-3">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <div>
              <p className="text-xs text-muted">{t(copy, "digest_tpex")}</p>
              <p className="font-display text-[22px] font-semibold leading-tight tabular-nums text-ink">
                {formatNumber(tp.close)}
              </p>
            </div>
            <div className="space-y-1 text-right">
              <Pct value={tp.change_pct} />
              <p className={`text-xs tabular-nums ${signTone(tp.change)}`}>
                {t(copy, "digest_points", {
                  points: signedInt(Math.round(tp.change)),
                })}
              </p>
            </div>
          </div>
          <PeriodPick changes={tp.periods} />
          {tp.low_52w !== undefined && tp.high_52w !== undefined && (
            <YearRange low={tp.low_52w} high={tp.high_52w} current={tp.close} />
          )}
        </div>
      )}
    </div>
  );
}

// US indices and VIX as one compact table: latest, day, 5 days (Vincent 2026-12-17: denser layout)
function GlobalBlock({ market }: { market: MarketDoc }) {
  if (!market.us.length && !market.vix) return null;
  const head = "pb-1.5 text-right font-normal";
  const row = "border-b border-rule/60 last:border-b-0";
  const vix = market.vix;
  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr className="border-b border-rule text-[11px] text-muted">
          <th scope="col" className="w-[34%] pb-1.5 text-left font-normal">{t(copy, "flows_table_item")}</th>
          <th scope="col" className={head}>{t(copy, "flows_table_latest")}</th>
          <th scope="col" className={head}>{t(copy, "dash_1d")}</th>
          <th scope="col" className={head}>{t(copy, "dash_col_5d")}</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {market.us.map((u) => (
          <tr key={u.symbol} className={row}>
            <th scope="row" className="truncate py-2 text-left font-medium text-ink">{u.name}</th>
            <td className="py-2 text-right text-ink">{formatNumber(u.close, 0)}</td>
            <td className={`py-2 text-right ${u.change_1d == null ? "text-muted" : signTone(u.change_1d)}`}>
              {u.change_1d == null ? "—" : formatSignedPercent(u.change_1d)}
            </td>
            <td className={`py-2 text-right ${signTone(u.change)}`}>{formatSignedPercent(u.change)}</td>
          </tr>
        ))}
        {vix && (
          <tr className={row}>
            <th scope="row" className="py-2 text-left font-medium text-ink">
              <span className="flex items-center gap-1">
                <span className="truncate">{t(copy, "week_vix")}</span>
                <Mood level={mood("us_vix", vix.close)} compact />
              </span>
            </th>
            <td className="py-2 text-right text-ink">{formatNumber(vix.close)}</td>
            {/* VIX is not a price: no up / down colours */}
            <td className="py-2 text-right text-ink-soft">{vix.change_1d === undefined ? "—" : formatSignedPercent(vix.change_1d)}</td>
            <td className="py-2 text-right text-ink-soft">{formatSignedPercent(vix.change)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

// a 0–100% bar with the value marked; neutral colour
function ShareBar({ value }: { value: number }) {
  return (
    <span
      aria-hidden="true"
      className="block h-1.5 overflow-hidden rounded-full bg-rule"
    >
      <span
        className="block h-full rounded-full bg-accent"
        style={{ width: `${Math.min(Math.max(value, 0), 1) * 100}%` }}
      />
    </span>
  );
}

function FundamentalsBlock({
  market,
  earnings,
}: {
  market: MarketDoc;
  earnings: MarketReport["earnings"];
}) {
  const cy = market.cycle;
  const pe = market.valuation?.pe;
  if (!cy && !earnings && !pe) return null;
  return (
    <div className="grid grid-cols-2 gap-2">
      {cy && (
        <div className={CELL}>
          <CellHead
            label={t(copy, "digest_cycle")}
          />
          <p className="flex items-center gap-2 text-lg font-semibold text-ink">
            <span
              aria-hidden="true"
              className="inline-block size-4 shrink-0 rounded-full"
              style={{ background: SIGNAL_FILL[cy.signal] }}
            />
            {t(copy, "digest_cycle_value", {
              signal: cy.signal,
              score: cy.score,
            })}
          </p>
          <p className="text-xs text-muted">
            {t(copy, "digest_cycle_month", { month: cy.month })}
          </p>
        </div>
      )}
      {pe && (
        <div className={CELL}>
          <CellHead
            label={t(copy, "digest_pe")}
            face={<Mood level={mood("market_pe", pe.percentile)} />}
          />
          <p className="text-lg font-semibold tabular-nums text-ink">
            {formatNumber(pe.current)} 倍
          </p>
          <ShareBar value={pe.percentile} />
          <p className="text-xs text-muted">
            {t(copy, "digest_pe_detail", { pct: formatPercent(pe.percentile) })}
          </p>
        </div>
      )}
      {earnings && (
        <>
          <div className={CELL}>
            <CellHead
              label={t(copy, "digest_revenue")}
              face={
                <Mood
                  level={mood(
                    "revenue_yoy_median",
                    earnings.revenue_yoy_median,
                  )}
                />
              }
            />
            <p
              className={`text-lg font-semibold tabular-nums ${signTone(earnings.revenue_yoy_median)}`}
            >
              {formatSignedPercent(earnings.revenue_yoy_median)}
            </p>
            <p className="text-xs text-muted">
              {t(copy, "digest_revenue_detail", {
                count: earnings.count,
                period: earnings.period,
              })}
            </p>
          </div>
          <div className={CELL}>
            <CellHead
              label={t(copy, "digest_eps_share")}
              face={
                <Mood
                  level={mood("eps_growth_share", earnings.eps_growth_share)}
                />
              }
            />
            <p className="text-lg font-semibold tabular-nums text-ink">
              {formatPercent(earnings.eps_growth_share)}
            </p>
            <ShareBar value={earnings.eps_growth_share} />
            <p className="text-xs text-muted">
              {t(copy, "digest_eps_share_detail")}
            </p>
          </div>
        </>
      )}
    </div>
  );
}

// Net buying of the three institutional groups as bars either side of zero: buy red, sell
// green (the Taiwan price colours), with the word beside the number as well.
function FlowsBlock({ market }: { market: MarketDoc }) {
  type Row = [string, "foreign_net" | "trust_net" | "dealer_net", number];
  const rows = (
    [
      ["digest_foreign", "foreign_net", market.foreign?.net],
      ["digest_trust", "trust_net", market.trust?.net],
      ["digest_dealer", "dealer_net", market.dealer?.net],
    ] as [Row[0], Row[1], number | undefined][]
  ).filter((r): r is Row => typeof r[2] === "number");
  const mg = market.margin;
  const sh = market.short;
  const fo = market.futures?.investors.find((i) => i.key === "foreign");
  if (!rows.length && !mg && !sh && !fo) return null;
  const max = Math.max(...rows.map((r) => Math.abs(r[2])), 1);
  return (
    <div className="space-y-2">
      {rows.length > 0 && (
        <div className="space-y-2.5 rounded-xl bg-paper p-4">
          <p className="text-xs text-muted">{t(copy, "digest_net_title")}</p>
          {rows.map(([key, , v]) => (
            <div
              key={key}
              className="grid grid-cols-[3.5rem_1fr_5.5rem] items-center gap-2 text-sm"
            >
              <span className="text-ink-soft">{t(copy, key)}</span>
              <span aria-hidden="true" className="relative h-3">
                <span className="absolute inset-y-[-3px] left-1/2 w-px bg-rule" />
                <span
                  className={`absolute inset-y-0 rounded-sm ${v >= 0 ? "left-1/2" : "right-1/2"} ${signBar(v)}`}
                  style={{ width: `${(Math.abs(v) / max) * 50}%` }}
                />
              </span>
              <span className="text-right tabular-nums">
                <span className={`font-semibold ${signTone(v)}`}>
                  {signedYi(v)}
                </span>
                <span className="ml-1 text-xs text-muted">
                  {t(copy, v >= 0 ? "mkt_buy" : "mkt_sell")}
                </span>
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {mg && (
          <div className={CELL}>
            <CellHead
              label={t(copy, "digest_margin")}
              face={<Mood level={mood("margin", mg.percentile)} />}
            />
            <p className="text-lg font-semibold tabular-nums text-ink">
              {t(copy, "digest_yi", { value: yi(mg.balance) })}
            </p>
            <p
              className={`text-xs tabular-nums ${signTone(mg.balance - mg.prev)}`}
            >
              {t(copy, "digest_vs_prev", {
                change: signedYi(mg.balance - mg.prev),
              })}
            </p>
          </div>
        )}
        {sh && (
          <div className={CELL}>
            <CellHead
              label={t(copy, "digest_short")}
              face={<Mood level={mood("short", sh.percentile)} />}
            />
            <p className="text-lg font-semibold tabular-nums text-ink">
              {t(copy, "digest_lots", { value: formatNumber(sh.balance, 0) })}
            </p>
            <p
              className={`text-xs tabular-nums ${signTone(sh.balance - sh.prev)}`}
            >
              {t(copy, "digest_vs_prev", {
                change: signedInt(sh.balance - sh.prev),
              })}
            </p>
          </div>
        )}
        {fo && (
          <div className={CELL}>
            <CellHead
              label={t(copy, "digest_futures")}
              face={<Mood level={mood("futures_oi", fo.net)} />}
            />
            <p
              className={`text-lg font-semibold tabular-nums ${signTone(fo.net)}`}
            >
              {t(copy, "digest_contracts", { value: signedInt(fo.net) })}
            </p>
            {fo.change_1d !== null && (
              <p className={`text-xs tabular-nums ${signTone(fo.change_1d)}`}>
                {t(copy, "digest_vs_prev", { change: signedInt(fo.change_1d) })}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function ReportDigest({
  market,
  report,
}: {
  market: MarketDoc;
  report: MarketReport;
}) {
  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <Heading>{t(copy, "digest_tw")}</Heading>
        <TaiwanBlock market={market} />
      </section>
      <section className="space-y-2">
        <Heading>{t(copy, "digest_us")}</Heading>
        <GlobalBlock market={market} />
      </section>
      <section className="space-y-2">
        <Heading>{t(copy, "digest_fund")}</Heading>
        <FundamentalsBlock market={market} earnings={report.earnings} />
      </section>
      <section className="space-y-2">
        <Heading>{t(copy, "digest_flows")}</Heading>
        <FlowsBlock market={market} />
      </section>
      {/* upcoming dates are left to 未來一個月重大事件, not repeated here */}
    </div>
  );
}

function WeekMove({ label, w }: { label: string; w: WeekChange }) {
  return (
    <div className={CELL}>
      <CellHead
        label={label}
      />
      <p className="text-lg font-semibold tabular-nums text-ink">
        {formatNumber(w.to, 0)}
      </p>
      <Pct value={w.change} />
    </div>
  );
}

/** The seven days of this week with a dot per scheduled release; today is filled in. */
export function WeekStrip({ market }: { market: MarketDoc }) {
  const cal = market.calendar;
  const today = market.generated_at;
  const days = Array.from(t(copy, "week_days"));
  const start = new Date(`${cal.week_start}T00:00:00Z`);
  const strip = days.map((wd, i) => {
    const iso = new Date(start.getTime() + i * 86400000)
      .toISOString()
      .slice(0, 10);
    return { wd, iso, count: cal.events.filter((e) => e.date === iso).length };
  });
  return (
        <div aria-hidden="true" className="grid grid-cols-7 gap-1">
          {strip.map((d) => (
            <div
              key={d.iso}
              className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 ${d.iso === today ? "bg-ink text-paper" : ""}`}
            >
              <span className={`text-[11px] ${d.iso === today ? "" : "text-muted"}`}>{d.wd}</span>
              <span
                className={`text-sm font-semibold tabular-nums ${d.iso === today ? "" : d.iso < today ? "text-muted" : "text-ink"}`}
              >
                {Number(d.iso.slice(8, 10))}
              </span>
              <span className="flex h-1.5 gap-0.5">
                {Array.from({ length: Math.min(d.count, 3) }, (_, i) => (
                  <span key={i} className="size-1.5 rounded-full bg-current opacity-60" />
                ))}
              </span>
            </div>
          ))}
        </div>
  );
}

export function WeekFacts({ market }: { market: MarketDoc }) {
  const w = market.week;
  const cal = market.calendar;
  const today = market.generated_at;
  const first = w?.taiex ?? w?.spx ?? w?.vix;
  const range = first
    ? first.start === first.end
      ? md(first.start)
      : `${md(first.start)}–${md(first.end)}`
    : "";
  const fs = w?.foreign_streak;
  return (
    <div className="space-y-5">
      {first && (
        <section className="space-y-2">
          <Heading>{t(copy, "week_moves", { range })}</Heading>
          <div className="grid grid-cols-3 gap-2">
            {w?.taiex && (
              <WeekMove label={t(copy, "digest_taiex")} w={w.taiex} />
            )}
            {w?.spx && (
              <WeekMove
                label={
                  market.us.find((u) => u.symbol === "^GSPC")?.name ?? "S&P 500"
                }
                w={w.spx}
              />
            )}
            {w?.vix && (
              <div className={CELL}>
                <CellHead
                  label={t(copy, "week_vix")}
                  face={<Mood level={mood("us_vix", w.vix.to)} />}
                />
                <p className="text-lg font-semibold tabular-nums text-ink">
                  {formatNumber(w.vix.to)}
                </p>
                <p className="text-xs tabular-nums text-muted">
                  {t(copy, "week_vix_from", { a: formatNumber(w.vix.from) })}
                </p>
                <p className="text-sm font-semibold tabular-nums text-ink-soft">
                  {w.vix.change > 0 ? "↑" : w.vix.change < 0 ? "↓" : "→"}{" "}
                  {formatPercent(Math.abs(w.vix.change))}
                </p>
              </div>
            )}
          </div>
        </section>
      )}
      {fs && (
        <div className="space-y-2 rounded-xl bg-paper p-4">
          <p className="flex items-center justify-between gap-2 text-[15px] font-semibold text-ink">
            {t(copy, "week_streak", {
              days: fs.days,
              side: t(copy, fs.side === "buy" ? "mkt_buy" : "mkt_sell"),
            })}
          </p>
          <div aria-hidden="true" className="flex flex-wrap gap-1">
            {Array.from({ length: Math.min(fs.days, 20) }, (_, i) => (
              <span
                key={i}
                className={`h-5 w-5 rounded ${fs.side === "buy" ? "bg-price-up" : "bg-price-down"}`}
              />
            ))}
          </div>
          <p className="text-sm tabular-nums text-ink-soft">
            {t(copy, "week_streak_detail", {
              amount: yi(Math.abs(fs.total)),
              end: md(fs.end),
            })}
          </p>
        </div>
      )}
      <section className="space-y-2">
        <Heading>
          {t(copy, "week_calendar", {
            range: `${md(cal.week_start)}–${md(cal.week_end)}`,
          })}
        </Heading>
        <WeekStrip market={market} />
        {cal.events.length ? (
          <ul className="divide-y divide-rule rounded-xl bg-paper px-3">
            {cal.events.map((e) => {
              const past = e.date < today;
              return (
                <li
                  key={e.date + e.name}
                  className={`flex items-center gap-3 py-2.5 text-sm ${past ? "opacity-60" : ""}`}
                >
                  <span className="flex w-12 shrink-0 flex-col items-center rounded-lg bg-surface/60 py-1 leading-tight">
                    <span className="text-[11px] text-muted">
                      週{e.weekday}
                    </span>
                    <span className="font-semibold tabular-nums text-ink">
                      {md(e.date)}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-ink">{e.name}</span>
                    {e.time && (
                      <span className="block text-xs text-muted">{e.time}</span>
                    )}
                  </span>
                  {e.date === today && (
                    <span className="shrink-0 rounded-full bg-navy px-2 py-0.5 text-xs font-medium text-white">
                      {t(copy, "week_today")}
                    </span>
                  )}
                  {past && (
                    <span className="shrink-0 text-xs text-muted">
                      {t(copy, "week_past")}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">
            {t(copy, "dash_calendar_none")}
            {cal.next &&
              ` ${t(copy, "dash_calendar_next", { date: cal.next.date, weekday: cal.next.weekday, name: cal.next.name })}`}
          </p>
        )}
      </section>
    </div>
  );
}
