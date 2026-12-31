import Change from "@/components/Change";
import Mood from "@/components/Mood";
import RangeBar from "@/components/RangeBar";
import { SIGNAL_FILL } from "@/lib/cycle";
import { getCopy, t } from "@/lib/data";
import {
  formatNumber,
  formatOneDecimal,
  formatPercent,
  formatSignedPercent,
} from "@/lib/format";
import { MAIN_PERIODS, periodKey } from "@/lib/periods";
import { mood } from "@/lib/status/moodRules";
import { signBar, signTone } from "@/lib/tone";
import type {
  MarketDoc,
  MarketReport,
} from "@/lib/types";

// The daily report and this week's events as tiles and bars, read at a glance. Every number
// is the same one the report sentences state (pipeline compute/market_report.py, market_facts.py).
// Signed amounts use the price colours (red up / more, green down / less); a missing number is left out.

const copy = getCopy();
const CELL = "min-w-0 space-y-1 rounded-xl bg-paper p-3";

const yi = (v: number) => formatOneDecimal(v / 1e8);
const signedYi = (v: number) => `${v > 0 ? "+" : ""}${yi(v)}`;
const signedInt = (v: number) => `${v > 0 ? "+" : ""}${formatNumber(v, 0)}`;

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[17px] font-semibold text-ink">{children}</h3>
  );
}

// tile label, with the mood face under it so neither is cut short
function CellHead({ label, face }: { label: string; face?: React.ReactNode }) {
  return (
    <p className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted">
      <span>{label}</span>
      {face}
    </p>
  );
}

function Pct({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return null;
  return <Change value={value} text={formatPercent(Math.abs(value))} />;
}

// Both indices over the three main periods in one table: read down to compare the two markets,
// across to compare the periods
function IndexPeriods({ market }: { market: MarketDoc }) {
  const rows = [
    { name: t(copy, "digest_taiex"), items: market.periods?.items },
    { name: t(copy, "digest_tpex"), items: market.tpex?.periods },
  ].filter((r) => r.items?.length);
  if (rows.length === 0) return null;
  return (
    <table className="w-full rounded-xl bg-paper text-[15px] tabular-nums">
      <caption className="sr-only">{t(copy, "periods_index")}</caption>
      <thead>
        <tr className="text-xs text-muted">
          <th scope="col" className="py-3 pl-4 text-left font-normal">{t(copy, "periods_index")}</th>
          {MAIN_PERIODS.map((d) => (
            <th key={d} scope="col" className="whitespace-nowrap py-3 pl-2 text-right font-normal last:pr-4">{t(copy, periodKey(d))}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name} className="border-t border-rule">
            <th scope="row" className="py-3 pl-4 text-left font-normal text-ink-soft">{r.name}</th>
            {MAIN_PERIODS.map((d) => {
              const v = r.items?.find((x) => x.days === d)?.change;
              return (
                <td key={d} className={`py-3 pl-2 text-right font-semibold last:pr-4 ${v === undefined ? "text-muted" : signTone(v)}`}>
                  {v === undefined ? "—" : formatSignedPercent(v)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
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
      quiet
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
    <div className="space-y-2">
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
      <YearRange low={idx.low_52w} high={idx.high_52w} current={idx.close} />
      </div>
      {tp && (
        <div className="space-y-3 rounded-xl bg-paper p-4">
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
          {tp.low_52w !== undefined && tp.high_52w !== undefined && (
            <YearRange low={tp.low_52w} high={tp.high_52w} current={tp.close} />
          )}
        </div>
      )}
      <IndexPeriods market={market} />
    </div>
  );
}

// S&P 500, Dow, Nasdaq, PHLX Semiconductor and VIX as tiles: the latest price and the day's change only (spec M13)
function GlobalBlock({ market }: { market: MarketDoc }) {
  const vix = market.vix;
  if (!market.us.length && !vix) return null;
  return (
    <div className="grid grid-cols-2 gap-2 *:last:odd:col-span-2">
      {market.us.map((u) => (
        <div key={u.symbol} className={CELL}>
          <CellHead label={u.name} />
          <p className="text-lg font-semibold tabular-nums text-ink">{formatNumber(u.close)}</p>
          <p className={`text-sm font-semibold tabular-nums ${u.change_1d == null ? "text-muted" : signTone(u.change_1d)}`}>
            {u.change_1d == null ? "—" : formatSignedPercent(u.change_1d)}
          </p>
        </div>
      ))}
      {vix && (
        <div className={CELL}>
          <CellHead label={t(copy, "week_vix")} />
          <p className="text-lg font-semibold tabular-nums text-ink">{formatNumber(vix.close)}</p>
          {/* VIX is not a price: no up / down colours */}
          <p className="text-sm font-semibold tabular-nums text-ink-soft">
            {vix.change_1d === undefined ? "—" : formatSignedPercent(vix.change_1d)}
          </p>
        </div>
      )}
    </div>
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
      <div className="grid grid-cols-2 gap-2 *:last:odd:col-span-2 sm:grid-cols-3 sm:*:last:odd:col-span-1">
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
