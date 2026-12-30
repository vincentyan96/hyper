import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { HealthTile } from "@/components/HealthTiles";
import { MotionRoot, Rise, RiseAlone, RiseGroup } from "@/components/intro/motion";
import HeroStage from "@/components/intro/HeroStage";
import RiverStory from "@/components/intro/RiverStory";
import Phrases from "@/components/intro/Phrases";
import ScrollText from "@/components/intro/ScrollText";
import { Columns, Mosaic, Trend } from "@/components/market/CardArt";
import { getCopy, getGroups, getIndex, getIndexCandles, getMarket, getStock, t } from "@/lib/data";
import { formatNumber, formatPrice } from "@/lib/format";

const copy = getCopy();
const tr = (k: string, v?: Record<string, string | number>) => t(copy, `intro_${k}`, v);

export const metadata: Metadata = { title: tr("title"), description: tr("hero_lead") };

/** the company every example on this page is drawn from */
const SAMPLE = "2330";

// Introduction to the site (apple.com style): one idea per screen, wide margins, and every picture
// drawn from the site's own data at build time. The daily pages keep their compact layout.
export default function IntroPage() {
  const stock = getStock(SAMPLE);
  const market = getMarket();
  const candles = getIndexCandles("TAIEX")?.slice(-60) ?? [];
  const zones = market.industry_map?.industries.flatMap((i) => i.valuation_zone ?? []) ?? [];
  const news = stock.news?.find((n) => n.summary && n.subject.includes("營收")) ?? stock.news?.find((n) => n.summary);
  const river = stock.valuation.series.flatMap((p) =>
    p.price !== null && p.bands.every((b) => b !== null) ? [{ date: p.date, price: p.price, bands: p.bands as number[] }] : [],
  );
  const open = tr("open");

  return (
    <MotionRoot>
      <article className="landing">
        <noscript>
          <style>{"[data-rise]{opacity:1!important;transform:none!important}"}</style>
        </noscript>

        <header className="overflow-hidden px-5 pb-24 pt-20 text-center sm:px-8 sm:pb-32 sm:pt-28">
          <h1 data-title="" className="intro-h1 hero-in">
            {tr("hero_1")}
            <br />
            {tr("hero_2")}
          </h1>
          <p className="intro-lead hero-in mx-auto mt-6 max-w-2xl" style={{ "--i": 1 } as React.CSSProperties}>
            {tr("hero_lead")}
          </p>
          <div className="hero-in mt-9 flex flex-wrap items-center justify-center gap-x-7 gap-y-3" style={{ "--i": 2 } as React.CSSProperties}>
            <Link href="/" className="intro-button">
              {tr("start")}
            </Link>
            <Link href={`/stock/${SAMPLE}/`} className="press flex min-h-11 items-center gap-0.5 text-[17px] text-brand">
              {tr("sample", { name: stock.name })}
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          </div>
          <div className="hero-in mx-auto mt-16 max-w-4xl sm:mt-20" style={{ "--i": 3 } as React.CSSProperties}>
            <HeroStage>
              <div className="intro-stage text-left">
                <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                  <p className="text-[28px] font-semibold leading-none tracking-tight text-ink sm:text-[40px]">
                    {stock.name}
                    <span className="ml-2.5 text-base font-normal tabular-nums text-muted">{stock.code}</span>
                  </p>
                  {stock.price && (
                    <p className="text-sm tabular-nums text-muted">{tr("close", { price: formatPrice(stock.price.close), date: stock.price.date })}</p>
                  )}
                </div>
                <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-4 md:grid-cols-4">
                  {stock.health.map((h) => (
                    <div key={h.dimension} className="rounded-2xl bg-paper p-4 [&_.lucide-chevron-down]:hidden">
                      <HealthTile item={h} labels={copy.ui.value_labels} peerMedianLabel={t(copy, "peer_median")} />
                    </div>
                  ))}
                </div>
              </div>
            </HeroStage>
            <p className="mt-6 text-center text-xs text-muted">{tr("sample_note", { period: stock.financials_period ?? "" })}</p>
          </div>
        </header>

        <section className="mx-auto max-w-4xl px-5 pb-32 pt-8 sm:px-8 sm:pb-48 sm:pt-16">
          <ScrollText text={tr("statement")} />
        </section>

        {stock.valuation.available && river.length > 1 && (
          <RiverStory
            points={river}
            title={tr("river_title")}
            lead={tr("river_lead")}
            finding={stock.valuation.summary}
            caption={tr("river_caption", { name: stock.name })}
            legend={{ price: tr("river_price"), band: tr("river_band") }}
          />
        )}

        <section aria-labelledby="intro-grid" className="mx-auto max-w-5xl px-5 py-24 sm:px-8 sm:py-32">
          <RiseGroup>
            <Rise>
              <h2 id="intro-grid" className="intro-h2">
                <Phrases text={tr("grid_title")} />
              </h2>
            </Rise>
            <Rise>
              <p className="intro-lead mt-4 max-w-xl">{tr("grid_lead")}</p>
            </Rise>
          </RiseGroup>
          <div className="mt-12 grid gap-4 sm:mt-16 sm:gap-5 md:grid-cols-6">
            <Bento href="/market/#move" className="md:col-span-4" title={tr("market_title")} text={tr("market_text")} open={open}>
              <Trend closes={candles.map((c) => c.close)} label={t(copy, "art_move")} />
            </Bento>
            <Bento order={1} href="/stocks/" className="md:col-span-2" title={tr("count_title")} text={tr("count_text", { full: getIndex().length })} open={open}>
              <p className="text-[64px] font-semibold leading-none tracking-[-0.045em] tabular-nums text-ink">{formatNumber(Object.keys(getGroups().stocks).length, 0)}
                <span className="ml-1.5 text-xl font-medium tracking-normal text-muted">{tr("count_unit")}</span>
              </p>
            </Bento>
            {zones.length > 0 && (
              <Bento href="/market/#industry-map" className="md:col-span-3" title={tr("industry_title")} text={tr("industry_text")} open={open}>
                <Mosaic zones={zones} label={t(copy, "art_industry_map")} />
              </Bento>
            )}
            {market.foreign && (
              <Bento order={1} href="/market/#flows" className="md:col-span-3" title={tr("flows_title")} text={tr("flows_text")} open={open}>
                <Columns values={market.foreign.series.slice(-20).map((p) => p.value)} label={t(copy, "art_flows")} />
              </Bento>
            )}
            {news?.summary && (
              <Bento href={`/stock/${SAMPLE}/#news`} className="md:col-span-4" title={tr("news_title")} text={tr("news_text")} open={open}>
                <div className="rounded-2xl bg-paper p-4 sm:p-5">
                  <p className="text-xs text-muted">{tr("news_label", { name: stock.name, date: news.date })}</p>
                  <p className="mt-2 line-clamp-4 text-[15px] leading-relaxed text-ink">{news.summary.at(-1)}</p>
                </div>
              </Bento>
            )}
            <Bento order={1} href="/#tracking" className="md:col-span-2" title={tr("holdings_title")} text={tr("holdings_text")} open={open}>
              <Ring label={tr("holdings_art")} />
            </Bento>
          </div>
        </section>

        <section className="px-5 pb-32 pt-16 text-center sm:px-8 sm:pb-48 sm:pt-24">
          <RiseGroup className="mx-auto max-w-4xl">
            <Rise>
              <h2 className="intro-h1">
                {tr("end_1")}
                <br />
                {tr("end_2")}
              </h2>
            </Rise>
            <Rise>
              <p className="intro-lead mx-auto mt-6 max-w-xl">{tr("end_lead")}</p>
            </Rise>
            <Rise className="mt-9 flex justify-center">
              <Link href="/" className="intro-button">
                {tr("start")}
              </Link>
            </Rise>
          </RiseGroup>
        </section>

        <footer className="mx-auto max-w-5xl space-y-1.5 border-t border-rule px-5 pb-32 pt-6 text-xs leading-relaxed text-muted sm:px-8 sm:pb-16">
          <p>{copy.disclaimer}</p>
          <p>{tr("dates", { quotes: market.index?.as_of ?? stock.as_of, sources: stock.sources.join("、") })}</p>
        </footer>
      </article>
    </MotionRoot>
  );
}

// One feature: words first, its picture resting on the lower edge. The whole tile is the link.
function Bento({ href, title, text, open, order = 0, className = "", children }: { href: string; title: string; text: string; open: string; order?: number; className?: string; children: React.ReactNode }) {
  return (
    <RiseAlone order={order} className={className}>
      <Link href={href} className="bento flex h-full flex-col justify-between gap-10 p-6 sm:p-8">
        <span className="block">
          <span className="flex items-center justify-between gap-3">
            <h3 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">{title}</h3>
            <span aria-label={open} className="bento-go flex size-8 shrink-0 items-center justify-center rounded-full">
              <ChevronRight size={18} aria-hidden="true" />
            </span>
          </span>
          <span className="intro-body mt-2 block max-w-md">{text}</span>
        </span>
        {children}
      </Link>
    </RiseAlone>
  );
}

const ARCS = [
  { len: 46, color: "var(--color-brand)" },
  { len: 30, color: "var(--color-stock)" },
  { len: 18, color: "var(--color-gold)" },
];

// Picture of a portfolio split; an illustration, and labelled as one
function Ring({ label }: { label: string }) {
  return (
    <div role="img" aria-label={label} className="space-y-3">
      <svg viewBox="0 0 120 120" className="mx-auto block w-36 -rotate-90" aria-hidden="true">
        {ARCS.map((a, i) => (
          <circle
            key={a.color}
            cx="60"
            cy="60"
            r="48"
            fill="none"
            stroke={a.color}
            strokeWidth="13"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${a.len - 5} 100`}
            strokeDashoffset={-(ARCS.slice(0, i).reduce((n, x) => n + x.len, 0) + i * 2)}
          />
        ))}
      </svg>
      <p aria-hidden="true" className="text-xs text-muted">
        {label}
      </p>
    </div>
  );
}
