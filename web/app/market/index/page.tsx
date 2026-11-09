import type { Metadata } from "next";
import Link from "next/link";

import Change from "@/components/Change";
import Footnote from "@/components/Footnote";
import GlassCard from "@/components/GlassCard";
import KChart from "@/components/KChart";
import Mood from "@/components/Mood";
import RangeBar from "@/components/RangeBar";
import { signTone } from "@/components/MarketDigest";
import { getCopy, getMarket, t, uiStrings } from "@/lib/data";
import { formatNumber, formatPercent, formatSignedPercent } from "@/lib/format";
import { mood } from "@/lib/status/moodRules";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "index_page_title") };

// TAIEX detail: the day's move, period returns and the K-line chart with switchable indicators
// (the same chart as the stock page, fed by kline/TAIEX.json).
export default function IndexPage() {
  const market = getMarket();
  const idx = market.index;
  const periods = market.periods?.items ?? [];
  const stats = (
    [
      [t(copy, "market_ytd"), idx?.ytd],
      [t(copy, "index_one_year"), idx?.one_year],
      [t(copy, "market_from_high"), idx?.from_high_52w],
      [t(copy, "market_from_low"), idx?.from_low_52w],
    ] as [string, number | null | undefined][]
  ).filter((s): s is [string, number] => typeof s[1] === "number");
  const text = {
    ...uiStrings(copy),
    kline_ind_vol: t(copy, "index_kline_vol"),
    kline_desc_vol: t(copy, "index_kline_vol_desc"),
    kline_ind_foreign: t(copy, "index_kline_foreign"),
    kline_desc_foreign: t(copy, "index_kline_foreign_desc"),
    kline_note: t(copy, "index_kline_note"),
  };
  return (
    <article className="space-y-5 sm:space-y-6">
      <header className="page-hero space-y-4">
        <nav aria-label="breadcrumb" className="text-sm text-muted">
          <Link href="/market/" className="hover:text-ink">
            {t(copy, "market_title")}
          </Link>
          <span aria-hidden="true" className="mx-2">
            /
          </span>
          <span className="text-ink">{t(copy, "index_page_title")}</span>
        </nav>
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">
          {t(copy, "index_page_title")}
        </h1>
        {idx && (
          <div className="space-y-2">
            <p className="font-display text-[52px] font-semibold leading-none tracking-tight tabular-nums text-ink">
              {formatNumber(idx.close)}
            </p>
            {idx.change !== null && idx.change_pct !== null && (
              <p
                className={`flex flex-wrap items-center gap-2 text-2xl font-semibold tabular-nums ${signTone(idx.change)}`}
              >
                <span aria-hidden="true">
                  {idx.change > 0 ? "▲" : idx.change < 0 ? "▼" : "—"}
                </span>
                {formatNumber(Math.abs(idx.change))}（
                {formatPercent(Math.abs(idx.change_pct))}）
                <Mood level={mood("index_day", idx.change_pct)} />
              </p>
            )}
            <p className="text-xs text-muted">
              {t(copy, "index_as_of", { date: idx.as_of })}
            </p>
          </div>
        )}
      </header>

      {periods.length > 0 && (
        <GlassCard className="space-y-3 p-4 sm:p-5">
          <h2 className="text-base font-semibold text-ink">
            {t(copy, "index_periods_title")}
          </h2>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {periods.map((p) => (
              <li
                key={p.days}
                className="flex flex-col items-center gap-1 rounded-xl bg-paper py-3"
              >
                <span className="text-xs text-muted">
                  {t(copy, "periods_tab", { days: p.days })}
                </span>
                <Change value={p.change} text={formatPercent(Math.abs(p.change))} />
                <Mood level={mood("index_period", p.change)} compact />
              </li>
            ))}
          </ul>
        </GlassCard>
      )}

      <GlassCard className="space-y-3 p-4 sm:p-5">
        <h2 className="text-base font-semibold text-ink">
          {t(copy, "kline_title")}
        </h2>
        <KChart code="TAIEX" text={text} foreignDays={0} />
      </GlassCard>

      {idx && (stats.length > 0 || idx.low_52w) && (
        <GlassCard className="space-y-4 p-4 sm:p-5">
          <h2 className="text-base font-semibold text-ink">
            {t(copy, "index_stats_title")}
          </h2>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {stats.map(([label, v]) => (
              <div key={label} className="space-y-1 rounded-xl bg-paper p-3">
                <dt className="flex items-center justify-between gap-2 text-xs text-muted">
                  {label}
                  <Mood level={mood("index_period", v)} compact />
                </dt>
                <dd
                  className={`text-lg font-semibold tabular-nums ${signTone(v)}`}
                >
                  {formatSignedPercent(v)}
                </dd>
              </div>
            ))}
          </dl>
          <RangeBar
            low={idx.low_52w}
            high={idx.high_52w}
            current={idx.close}
            text={{
              low: formatNumber(idx.low_52w, 0),
              high: formatNumber(idx.high_52w, 0),
              current: formatNumber(idx.close, 0),
            }}
            labels={{
              low: t(copy, "tech_range_low"),
              high: t(copy, "tech_range_high"),
              now: t(copy, "tech_range_now"),
            }}
          />
        </GlassCard>
      )}

      <Footnote label={t(copy, "disclaimer_label")}>
        <p>{copy.disclaimer}</p>
      </Footnote>
    </article>
  );
}
