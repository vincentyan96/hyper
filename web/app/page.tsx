import Link from "next/link";

import HomeSearch from "@/components/HomeSearch";
import { ChevronRight, EtfIcon, MarketIcon, PortfolioIcon, StockIcon } from "@/components/Icons";
import { getCopy, getEtfs, getIndex, getMarket, t } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";

// tile icon colours per section (globals.css section hues)
const TONES: Record<string, string> = {
  market: "bg-market/10 text-market",
  stock: "bg-stock/10 text-stock",
  etf: "bg-etf/10 text-etf",
  portfolio: "bg-portfolio/10 text-portfolio",
};

export default function Home() {
  const copy = getCopy();
  const stocks = getIndex();
  const market = getMarket();
  const index = market.index;

  const tiles = [
    {
      href: "/market/",
      title: t(copy, "nav_market"),
      desc: t(copy, "tile_market_desc"),
      stat: index ? `${t(copy, "snapshot_index")} ${formatNumber(index.close)}` : null,
      Icon: MarketIcon,
      tone: "market",
    },
    {
      href: "/stocks/",
      title: t(copy, "nav_stocks"),
      desc: t(copy, "tile_stocks_desc"),
      stat: t(copy, "tile_stocks_stat", { count: stocks.length }),
      Icon: StockIcon,
      tone: "stock",
    },
    {
      href: "/etfs/",
      title: t(copy, "nav_etfs"),
      desc: t(copy, "tile_etfs_desc"),
      stat: t(copy, "tile_etfs_stat", { count: getEtfs().length }),
      Icon: EtfIcon,
      tone: "etf",
    },
    {
      href: "/portfolio/",
      title: t(copy, "nav_portfolio"),
      desc: t(copy, "tile_portfolio_desc"),
      stat: t(copy, "tile_portfolio_stat"),
      Icon: PortfolioIcon,
      tone: "portfolio",
    },
  ];

  const etfGroup = t(copy, "portfolio_etf_group");
  const searchItems = [
    ...stocks.map((s) => ({ code: s.code, name: s.name, href: `/stock/${s.code}/`, tag: s.industry })),
    ...getEtfs().map((e) => ({ code: e.code, name: e.name, href: `/etf/${e.code}/`, tag: etfGroup })),
  ];

  return (
    <div className="space-y-8">
      <header className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-[26px] font-semibold tracking-tight text-ink">{t(copy, "tagline")}</h1>
          <p className="text-sm text-muted">{t(copy, "home_intro")}</p>
        </div>
        <HomeSearch
          items={searchItems}
          placeholder={t(copy, "search_placeholder")}
          label={t(copy, "search_label")}
          empty={t(copy, "search_empty")}
        />
      </header>

      <nav aria-label={t(copy, "site_name")} className="grid gap-3 sm:grid-cols-2">
        {tiles.map(({ href, title, desc, stat, Icon, tone }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-center gap-4 rounded-2xl border border-rule bg-surface p-5 shadow-[0_1px_2px_rgb(16_24_40/0.04)] transition hover:border-ink/25 hover:shadow-[0_2px_12px_rgba(26,26,26,0.06)] active:scale-[0.99] sm:flex-col sm:items-start sm:gap-5 sm:p-6"
          >
            <span className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}>
              <Icon size={24} />
            </span>
            <span className="min-w-0 flex-1 space-y-1">
              <span className="block text-lg font-semibold text-ink">{title}</span>
              <span className="block text-sm leading-relaxed text-muted">
                {/* break only after "、", never inside a term such as 存股回測 */}
                {desc.split("、").map((term, i, all) => (
                  <span key={term} className="whitespace-nowrap">
                    {term}
                    {i < all.length - 1 && "、"}
                  </span>
                ))}
              </span>
              {stat && <span className="block pt-1 text-xs tabular-nums text-ink-soft">{stat}</span>}
            </span>
            <ChevronRight size={20} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 sm:hidden" />
          </Link>
        ))}
      </nav>

      {index && market.thermometer && (
        <section aria-labelledby="snapshot" className="space-y-3">
          <div className="section-title flex items-baseline justify-between gap-3 border-b border-rule pb-3">
            <h2 id="snapshot" className="text-base font-semibold text-ink">
              {t(copy, "snapshot_title")}
            </h2>
            <span className="text-xs tabular-nums text-muted">{t(copy, "snapshot_date", { date: index.as_of })}</span>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            <div>
              <dt className="text-xs text-muted">{t(copy, "snapshot_index")}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{formatNumber(index.close)}</dd>
              <dd className="text-sm tabular-nums text-ink-soft">
                {index.change !== null && index.change > 0 ? "+" : ""}
                {formatNumber(index.change)}（{index.change_pct !== null && index.change_pct > 0 ? "+" : ""}
                {formatPercent(index.change_pct)}）
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t(copy, "snapshot_thermo")}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{formatPercent(market.thermometer.median)}</dd>
              <dd className="text-sm text-ink-soft">{t(copy, `zone_full_${market.thermometer.zone}`)}</dd>
            </div>
          </dl>
        </section>
      )}

      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </div>
  );
}
