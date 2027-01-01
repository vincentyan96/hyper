import DailyBrief from "@/components/DailyBrief";
import GlassCard from "@/components/GlassCard";

import HomeAllocation from "@/components/HomeAllocation";
import HomeHoldings, { type HoldingMeta } from "@/components/HomeHoldings";
import HoldingsTracker, { type TrackerQuote } from "@/components/HoldingsTracker";
import Info from "@/components/Info";
import type { ModuleItem } from "@/components/ModuleList";
import Tabs from "@/components/Tabs";
import {
  NEWS_CATEGORIES,
  getAllocationConfig,
  getIndexCandles,
  getCopy,
  getEtfs,
  getFeeRules,
  getHomeHoldings,
  getHomeNews,
  getIndex,
  getMarket,
  t,
  uiStrings,
} from "@/lib/data";
import { formatPercent } from "@/lib/format";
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
    <div className="section-title flex items-center justify-between gap-3">
      <h2 id={id} className="scroll-mt-28 text-base font-semibold text-ink">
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

/** The home modules in the default order, and the three parts of 我的持股 on their own (客製化). */
export function homeModules(): { items: ModuleItem[]; parts: ModuleItem[]; quotes: Record<string, TrackerQuote> } {
  const copy = getCopy();
  const stocks = getIndex();
  const etfs = getEtfs();
  const market = getMarket();
  const news = getHomeNews();
  const info = getHomeHoldings();
  const allocConfig = getAllocationConfig();
  const taiex = getIndexCandles("TAIEX");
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
      href: null,
      level: null,
      badge: null,
      news: info[e.code]?.news_30d ?? 0,
      ex: info[e.code]?.ex ?? null,
    };
  const quotes: Record<string, TrackerQuote> = {};
  for (const s of stocks)
    quotes[s.code] = {
      name: s.name,
      href: `/stock/${s.code}/`,
      close: s.close,
      change_pct: s.change_pct ?? null,
    };
  for (const e of etfs)
    quotes[e.code] = {
      name: e.name,
      href: null,
      close: e.close,
      change_pct: e.change_pct ?? null,
      is_etf: true,
    };
  const ui = uiStrings(copy);
  const trackText = Object.fromEntries(
    Object.entries(ui).filter(
      ([k]) =>
        k.startsWith("track_") || k.startsWith("pf_"),
    ),
  );
  const BRIEF = "assistant_brief_";
  const briefText = Object.fromEntries(Object.entries(ui).flatMap(([k, v]) => (k.startsWith(BRIEF) ? [[k.slice(BRIEF.length), v]] : [])));
  const ex = Object.fromEntries(Object.entries(meta).flatMap(([code, m]) => (m.ex ? [[code, m.ex]] : [])));
  const asOf = (market.index?.as_of ?? market.generated_at)
    .slice(0, 10)
    .replaceAll("-", "/");
  const rules = getFeeRules();
  const pct = (v: number) => `${Number((v * 100).toFixed(4))}%`;
  const trackingModule = (
    <section aria-labelledby="tracking" className="home-hero card-in">
      <Title
        id="tracking"
        title={t(copy, "home_track_title")}
        info={
          <Info
            k="tracking"
            values={{
              rate: pct(rules.commission_rate),
              min: rules.min_fee,
              tax_stock: pct(rules.tax_stock),
              tax_etf: pct(rules.tax_etf),
            }}
          >
            <span className="block">{t(copy, "track_info")}</span>
          </Info>
        }
      />
      <HoldingsTracker
        quotes={quotes}
        asOf={asOf}
        text={trackText}
        rules={rules}
      />
    </section>
  );

  const allocation = (
        <HomeAllocation
          config={allocConfig}
          candles={taiex}
          copy={copy}
          basis={{ quotes, rules, asOf }}
          changePct={market.index?.change_pct ?? null}
        />
  );
  const mine = (
        <HomeHoldings
          meta={meta}
          text={{
            empty: t(copy, "home_holdings_empty"),
            empty_link: t(copy, "home_holdings_empty_link"),
            news: t(copy, "home_holdings_news"),
            ex: t(copy, "home_holdings_ex"),
            ex_stock: t(copy, "home_holdings_ex_stock"),
            manage: t(copy, "home_holdings_manage"),
          }}
        />
  );
  const brief = (
        <DailyBrief quotes={quotes} ex={ex} text={briefText} disclaimer={copy.disclaimer} />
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
      <Tabs
        labels={[t(copy, "home_alloc_tab"), t(copy, "home_holdings_title"), t(copy, "home_brief_tab")]}
        initial={1}
      >
        {allocation}
        {mine}
        {brief}
      </Tabs>
    </GlassCard>
  );

  const newsModule = (
    <GlassCard aria-labelledby="news" className="space-y-3">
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
      <Tabs labels={NEWS_CATEGORIES.map((k) => t(copy, `home_news_${k}`))}>
        {NEWS_CATEGORIES.map((k) => news.categories[k] ?? []).map((list, i) =>
          list.length === 0 ? (
            <p key={i} className="text-ink-soft">
              {t(copy, "home_news_none")}
            </p>
          ) : (
            <ul key={i} className="-my-1 divide-y divide-rule">
              {list.map((n) => (
                <li key={n.link} className="space-y-1.5 py-3.5">
                  <a
                    href={n.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-[16px] font-medium leading-snug text-ink hover:text-brand"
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
    tracking: trackingModule,
    holdings: holdingsModule,
    news: newsModule,
  };
  const part = (id: string, title: string, node: React.ReactNode): ModuleItem => ({
    id,
    title,
    node: (
      <GlassCard aria-label={title} className="space-y-3">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {node}
      </GlassCard>
    ),
  });
  return {
    items: MODULES.home.filter((m) => nodes[m.id]).map((m) => ({ id: m.id, title: t(copy, m.title), node: nodes[m.id], wide: "wide" in m })),
    parts: [
      part("alloc", t(copy, "home_alloc_tab"), allocation),
      part("mine", t(copy, "home_holdings_title"), mine),
      part("brief", t(copy, "home_brief_tab"), brief),
    ],
    quotes,
  };
}
