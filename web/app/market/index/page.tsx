import type { Metadata } from "next";
import Link from "next/link";

import Footnote from "@/components/Footnote";
import GlassCard from "@/components/GlassCard";
import KChart from "@/components/KChart";
import StarNote from "@/components/StarNote";
import { signTone } from "@/components/MarketDigest";
import { getCopy, getMarket, t, uiStrings } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "index_page_title") };

// Index K-line charts: TAIEX and TPEx, each with the day's move and the same K-line chart as the stock
// page (kline/TAIEX.json, kline/TPEx.json).
function IndexBlock({
  name,
  close,
  change,
  changePct,
  asOf,
  children,
}: {
  name: string;
  close: number;
  change: number | null;
  changePct: number | null;
  asOf: string;
  children: React.ReactNode;
}) {
  return (
    <GlassCard className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h2 className="text-base font-semibold text-ink">{name}</h2>
          <p className="font-display text-[40px] font-semibold leading-none tracking-tight tabular-nums text-ink">
            {formatNumber(close)}
          </p>
        </div>
        <div className="space-y-1 text-right">
          {change !== null && changePct !== null && (
            <p
              className={`flex items-center justify-end gap-1.5 text-lg font-semibold tabular-nums ${signTone(change)}`}
            >
              <span aria-hidden="true">
                {change > 0 ? "▲" : change < 0 ? "▼" : "—"}
              </span>
              {formatNumber(Math.abs(change))}（{formatPercent(Math.abs(changePct))}）
            </p>
          )}
          <p className="text-xs text-muted">
            {t(copy, "index_as_of", { date: asOf })}
          </p>
        </div>
      </div>
      {children}
    </GlassCard>
  );
}

// indicators on the index chart, in the order of the title ★ note
const HELP = ["ma", "vol", "macd", "dmi", "rsi", "bias", "obv", "foreign"] as const;

export default function IndexPage() {
  const market = getMarket();
  const idx = market.index;
  const tp = market.tpex;
  const text = {
    ...uiStrings(copy),
    kline_ind_vol: t(copy, "index_kline_vol"),
    kline_desc_vol: t(copy, "index_kline_vol_desc"),
    kline_ind_bias: t(copy, "index_kline_bias"),
    kline_ind_obv: t(copy, "index_kline_obv"),
    kline_ind_foreign: t(copy, "index_kline_foreign"),
    kline_desc_foreign: t(copy, "index_kline_foreign_desc"),
    kline_note: `${t(copy, "index_kline_note")}${t(copy, "index_kline_holding_note")}`,
    ...Object.fromEntries(HELP.map((id) => [`kline_help_${id}`, t(copy, `index_help_${id}`)])),
  };
  const tpexText = {
    ...text,
    kline_desc_vol: t(copy, "tpex_kline_vol_desc"),
    kline_desc_foreign: t(copy, "tpex_kline_foreign_desc"),
    kline_note: `${t(copy, "tpex_kline_note")}${t(copy, "index_kline_holding_note")}`,
  };
  return (
    <article className="space-y-5 sm:space-y-6">
      <header className="page-hero space-y-2">
        <nav aria-label="breadcrumb" className="text-sm text-muted">
          <Link href="/market/" className="hover:text-ink">
            {t(copy, "market_title")}
          </Link>
          <span aria-hidden="true" className="mx-2">
            /
          </span>
          <span className="text-ink">{t(copy, "index_page_title")}</span>
        </nav>
        <h1 className="flex items-center gap-1.5 text-[28px] font-semibold tracking-tight text-ink">
          {t(copy, "index_page_title")}
          <StarNote label={t(copy, "index_help_title")} align="left">
            {HELP.map((id) => (
              <span key={id} className="mb-2 block text-sm font-normal leading-relaxed last:mb-0">
                {t(copy, `index_help_${id}`)}
              </span>
            ))}
          </StarNote>
        </h1>
      </header>

      {idx && (
        <IndexBlock
          name={t(copy, "digest_taiex")}
          close={idx.close}
          change={idx.change}
          changePct={idx.change_pct}
          asOf={idx.as_of}
        >
          <KChart code="TAIEX" text={text} foreignDays={0} variant="index" />
        </IndexBlock>
      )}

      {tp && (
        <IndexBlock
          name={t(copy, "digest_tpex")}
          close={tp.close}
          change={tp.change}
          changePct={tp.change_pct}
          asOf={tp.as_of}
        >
          <KChart code="TPEx" text={tpexText} foreignDays={0} variant="index" />
        </IndexBlock>
      )}

      <Footnote label={t(copy, "disclaimer_label")}>
        <p>{copy.disclaimer}</p>
      </Footnote>
    </article>
  );
}
