import Link from "next/link";

import Change from "@/components/Change";
import HomeSearch from "@/components/HomeSearch";
import { ChevronRight } from "@/components/Icons";
import Tabs from "@/components/Tabs";
import Term from "@/components/Term";
import { getCopy, getEtfs, getHomeNews, getIndex, getMarket, t } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";

export default function Home() {
  const copy = getCopy();
  const stocks = getIndex();
  const market = getMarket();
  const news = getHomeNews();
  const index = market.index;
  const th = market.thermometer;
  const etfGroup = t(copy, "portfolio_etf_group");
  const searchItems = [
    ...stocks.map((s) => ({ code: s.code, name: s.name, href: `/stock/${s.code}/`, tag: s.industry })),
    ...getEtfs().map((e) => ({ code: e.code, name: e.name, href: `/etf/${e.code}/`, tag: etfGroup })),
  ];
  const updated = news.updated_at ? `${news.updated_at.slice(5, 10).replace("-", "/")} ${news.updated_at.slice(11, 16)}` : null;

  return (
    <div className="space-y-5">
      <header className="page-hero space-y-4">
        <h1 className="text-[22px] font-semibold leading-snug tracking-tight text-ink sm:text-[26px]">{t(copy, "tagline")}</h1>
        <HomeSearch items={searchItems} placeholder={t(copy, "home_search_placeholder")} label={t(copy, "search_label")} empty={t(copy, "home_search_empty")} />
      </header>

      {index && (
        <Link
          href="/market/"
          className="flex items-center gap-3 rounded-[1.375rem] bg-surface p-4 shadow-[0_1px_2px_rgb(20_23_31/0.04),0_12px_32px_-18px_rgb(20_23_31/0.22)] transition hover:-translate-y-0.5"
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-xs text-muted">{t(copy, "snapshot_index")}</span>
              <span className="font-display text-[22px] font-semibold tabular-nums text-ink">{formatNumber(index.close)}</span>
              <Change value={index.change} text={`${formatNumber(Math.abs(index.change ?? 0))}（${formatPercent(Math.abs(index.change_pct ?? 0))}）`} />
            </span>
            {th && (
              <span className="mt-2 flex items-center gap-2 text-sm text-ink-soft">
                <span className="shrink-0">{t(copy, "home_valuation", { zone: t(copy, `zone_full_${th.zone}`) })}</span>
                <span className="relative h-1.5 w-24 rounded-full bg-gradient-to-r from-brand/15 via-brand/35 to-brand/70" aria-hidden="true">
                  <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-brand" style={{ left: `${th.median * 100}%` }} />
                </span>
                <span className="whitespace-nowrap text-xs tabular-nums text-muted">{index.as_of.slice(5).replace("-", "/")}</span>
              </span>
            )}
          </span>
          <ChevronRight size={20} className="shrink-0 text-muted" />
        </Link>
      )}
      {th && (
        <p className="-mt-3 px-1 text-xs text-muted">
          <Term label={t(copy, "home_valuation_how")} tip={t(copy, "home_valuation_tip", { median: formatPercent(th.median), count: th.count, low: formatPercent(market.low_below), high: formatPercent(market.high_above) })} />
        </p>
      )}

      <section aria-labelledby="news" className="space-y-4">
        <div className="section-title flex items-baseline justify-between gap-3 border-b border-rule pb-3">
          <h2 id="news" className="text-base font-semibold text-ink">
            {t(copy, "home_news_title")}
          </h2>
          {updated && <span className="text-xs tabular-nums text-muted">{t(copy, "home_news_updated", { time: updated })}</span>}
        </div>
        <Tabs labels={[t(copy, "home_news_tw"), t(copy, "home_news_us")]}>
          <div className="space-y-3">
            {news.tw.length === 0 ? (
              <p className="text-ink-soft">{t(copy, "home_news_none")}</p>
            ) : (
              <ul className="divide-y divide-rule">
                {news.tw.map((n) => (
                  <li key={`${n.code}-${n.date}-${n.time}`} className="space-y-1.5 py-3">
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      <Link href={`/stock/${n.code}/#news`} className="rounded-full bg-stock/10 px-2 py-0.5 font-medium text-stock hover:bg-stock/20">
                        {n.code} {n.name}
                      </Link>
                      <span>{n.industry}</span>
                      <span className="tabular-nums">
                        {n.date.slice(5).replace("-", "/")} {n.time.slice(0, 5)}
                      </span>
                      {n.summary && <span className="rounded border border-rule px-1 text-[11px]">{t(copy, "news_ai")}</span>}
                    </p>
                    <p className="line-clamp-3 whitespace-pre-line text-[15px] leading-relaxed text-ink">{n.summary ?? n.subject}</p>
                    <Link href={`/stock/${n.code}/#news`} className="text-xs text-brand hover:underline">
                      {t(copy, "home_news_original")}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="text-ink-soft">{t(copy, "home_news_us_pending")}</p>
        </Tabs>
        <p className="text-xs text-muted">{t(copy, "home_news_note")}</p>
      </section>

      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </div>
  );
}
