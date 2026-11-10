import type { Metadata } from "next";
import Link from "next/link";

import Change from "@/components/Change";
import Footnote from "@/components/Footnote";
import GlassCard from "@/components/GlassCard";
import KChart from "@/components/KChart";
import Tabs from "@/components/Tabs";
import { signTone } from "@/components/MarketDigest";
import { getCopy, getMarket, t, uiStrings } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "index_page_title") };

// TAIEX detail: the day's move, one chosen period return and the K-line chart with switchable indicators
// (the same chart as the stock page, fed by kline/TAIEX.json).
export default function IndexPage() {
  const market = getMarket();
  const idx = market.index;
  const periods = market.periods?.items ?? [];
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
          {/* one period at a time: the chosen tab's change only */}
          <Tabs
            labels={periods.map((p) => t(copy, "periods_tab", { days: p.days }))}
          >
            {periods.map((p) => (
              <p key={p.days} className="flex justify-center">
                <Change
                  value={p.change}
                  size="lg"
                  text={formatPercent(Math.abs(p.change))}
                />
              </p>
            ))}
          </Tabs>
        </GlassCard>
      )}

      <GlassCard className="space-y-3 p-4 sm:p-5">
        <h2 className="text-base font-semibold text-ink">
          {t(copy, "kline_title")}
        </h2>
        <KChart code="TAIEX" text={text} foreignDays={0} />
      </GlassCard>

      <Footnote label={t(copy, "disclaimer_label")}>
        <p>{copy.disclaimer}</p>
      </Footnote>
    </article>
  );
}
