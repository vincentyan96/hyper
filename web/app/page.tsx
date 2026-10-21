import Link from "next/link";
import { Gauge, Minus, Newspaper, TrendingDown, TrendingUp } from "lucide-react";
import GlassCard from "@/components/GlassCard";

import Change from "@/components/Change";
import HomeHoldings, { type HoldingMeta } from "@/components/HomeHoldings";
import Info from "@/components/Info";
import ModuleList from "@/components/ModuleList";
import StatusBadge from "@/components/StatusBadge";
import Tabs from "@/components/Tabs";
import {
  getCopy,
  getEtfs,
  getHomeHoldings,
  getHomeNews,
  getIndex,
  getMarket,
  t,
} from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";
import { MODULES } from "@/lib/modules/registry";

function Title({
  id,
  title,
  aside,
  info,
}: {
  id: string;
  title: string;
  aside?: string | null;
  info: React.ReactNode;
}) {
  return (
    <div className="section-title flex items-center justify-between gap-3 border-b border-rule pb-3">
      <h2 id={id} className="text-base font-semibold text-ink">
        {title}
      </h2>
      <span className="flex items-center gap-2">
        {aside && (
          <span className="text-xs tabular-nums text-muted">{aside}</span>
        )}
        {info}
      </span>
    </div>
  );
}

export default function Home() {
  const copy = getCopy();
  const stocks = getIndex();
  const etfs = getEtfs();
  const market = getMarket();
  const news = getHomeNews();
  const info = getHomeHoldings();
  const index = market.index;
  const pe = market.valuation?.pe;
  const updated = news.updated_at
    ? `${news.updated_at.slice(5, 10).replace("-", "/")} ${news.updated_at.slice(11, 16)}`
    : null;
  const md = (d: string) => d.slice(5, 10).replace("-", "/");

  const meta: Record<string, HoldingMeta> = {};
  for (const s of stocks)
    meta[s.code] = {
      name: s.name,
      href: `/stock/${s.code}/`,
      level: s.valuation?.zone ?? null,
      badge: s.valuation
        ? `${t(copy, "hero_valuation")} ${t(copy, `zone_full_${s.valuation.zone}`)}`
        : null,
      news: info[s.code]?.news_30d ?? 0,
      ex: info[s.code]?.ex ?? null,
    };
  for (const e of etfs)
    meta[e.code] = {
      name: e.name,
      href: `/etf/${e.code}/`,
      level: null,
      badge: null,
      news: info[e.code]?.news_30d ?? 0,
      ex: info[e.code]?.ex ?? null,
    };
  const newsCount = news.tw.length + news.us.length;
  const IndexIcon =
    !index || !index.change ? Minus : index.change > 0 ? TrendingUp : TrendingDown;
  const iconChip =
    "flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand";
  const statLabel = "text-xs text-muted";
  const indexModule = index && (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <GlassCard tile index={0} className="col-span-2 p-4 sm:col-span-1">
        <div className="flex items-start justify-between gap-2">
          <span className={iconChip}>
            <IndexIcon size={18} aria-hidden="true" />
          </span>
          <Info
            k="taiex"
            date={index.as_of}
            now={
              <>
                <span className="block">
                  {formatNumber(index.close)}（
                  {index.change !== null && index.change > 0 ? "+" : ""}
                  {formatNumber(index.change)}）
                </span>
                {pe?.status && (
                  <StatusBadge
                    level={pe.status.level}
                    text={`${t(copy, "hero_valuation")} ${pe.status.badge}`}
                  />
                )}
              </>
            }
          >
            <span className="block">
              {t(copy, "home_index_info", {
                low: formatPercent(market.low_below),
                high: formatPercent(market.high_above),
              })}
            </span>
          </Info>
        </div>
        <Link href="/market/" className="mt-3 block space-y-1">
          <span className={statLabel}>{t(copy, "snapshot_index")}</span>
          <span className="block font-display text-2xl font-semibold tabular-nums text-ink">
            {formatNumber(index.close)}
          </span>
          <Change
            value={index.change}
            text={`${formatNumber(Math.abs(index.change ?? 0))}（${formatPercent(Math.abs(index.change_pct ?? 0))}）`}
          />
        </Link>
      </GlassCard>

      <GlassCard tile index={1} className="p-4">
        <Link href="/market/" className="block space-y-3">
          <span className={iconChip}>
            <Gauge size={18} aria-hidden="true" />
          </span>
          <span className="block space-y-1.5">
            <span className={`block ${statLabel}`}>
              {t(copy, "home_stat_valuation")}
            </span>
            {pe?.status ? (
              <StatusBadge level={pe.status.level} text={pe.status.badge} />
            ) : (
              <span className="block text-ink-soft">—</span>
            )}
          </span>
        </Link>
      </GlassCard>

      <GlassCard tile index={2} className="p-4">
        <a href="#news" className="block space-y-3">
          <span className={iconChip}>
            <Newspaper size={18} aria-hidden="true" />
          </span>
          <span className="block space-y-1">
            <span className={`block ${statLabel}`}>
              {t(copy, "home_stat_news")}
            </span>
            <span className="block font-display text-2xl font-semibold tabular-nums text-ink">
              {t(copy, "home_stat_news_count", { n: String(newsCount) })}
            </span>
          </span>
        </a>
      </GlassCard>
    </div>
  );

  const holdingsModule = (
    <GlassCard aria-labelledby="holdings" className="space-y-3">
      <Title
        id="holdings"
        title={t(copy, "home_holdings_title")}
        info={
          <Info k="holdings">
            <span className="block">{t(copy, "home_holdings_info")}</span>
            <span className="block">
              {t(copy, "home_holdings_rule", {
                low: formatPercent(market.low_below),
                high: formatPercent(market.high_above),
              })}
            </span>
          </Info>
        }
      />
      <HomeHoldings
        meta={meta}
        text={{
          empty: t(copy, "home_holdings_empty"),
          empty_link: t(copy, "home_holdings_empty_link"),
          news: t(copy, "home_holdings_news"),
          ex: t(copy, "home_holdings_ex"),
          ex_stock: t(copy, "home_holdings_ex_stock"),
          no_ex: t(copy, "home_holdings_no_ex"),
          manage: t(copy, "home_holdings_manage"),
        }}
      />
    </GlassCard>
  );

  const newsModule = (
    <GlassCard aria-labelledby="news" className="space-y-4">
      <Title
        id="news"
        title={t(copy, "home_news_title")}
        aside={updated && t(copy, "home_news_updated", { time: updated })}
        info={
          <Info k="news_today" date={news.updated_at?.slice(0, 10)}>
            <span className="block">{t(copy, "home_news_note")}</span>
          </Info>
        }
      />
      <Tabs labels={[t(copy, "home_news_tw"), t(copy, "home_news_us")]}>
        {[news.tw, news.us].map((list, i) =>
          list.length === 0 ? (
            <p key={i} className="text-ink-soft">
              {t(copy, "home_news_none")}
            </p>
          ) : (
            <ul key={i} className="divide-y divide-rule">
              {list.map((n) => (
                <li key={n.link} className="space-y-1.5 py-3">
                  <a
                    href={n.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-[15px] font-medium leading-relaxed text-ink hover:text-brand"
                  >
                    {n.title}
                  </a>
                  <p className="flex flex-wrap gap-x-3 text-xs text-muted">
                    <span>{n.source}</span>
                    <span className="tabular-nums">
                      {md(n.published)} {n.published.slice(11, 16)}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          ),
        )}
      </Tabs>
    </GlassCard>
  );

  const nodes: Record<string, React.ReactNode> = {
    index: indexModule,
    holdings: holdingsModule,
    news: newsModule,
  };
  return (
    <div className="space-y-5">
      <h1 className="sr-only">{t(copy, "site_name")}</h1>

      <ModuleList
        page="home"
        items={MODULES.home
          .filter((m) => nodes[m.id])
          .map((m) => ({
            id: m.id,
            title: t(copy, m.title),
            node: nodes[m.id],
          }))}
        labels={{
          edit: t(copy, "module_edit"),
          done: t(copy, "module_done"),
          reset: t(copy, "module_reset"),
          hint: t(copy, "module_hint"),
          tip: t(copy, "module_tip"),
          drag: t(copy, "module_drag"),
        }}
      />

      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </div>
  );
}
