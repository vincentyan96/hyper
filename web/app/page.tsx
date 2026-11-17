import GlassCard from "@/components/GlassCard";

import HomeAllocation from "@/components/HomeAllocation";
import HomeHoldings, { type HoldingMeta } from "@/components/HomeHoldings";
import {
  ManualTracker,
  PhotoTracker,
  type TrackerQuote,
} from "@/components/HoldingsTracker";
import Info from "@/components/Info";
import ModuleList from "@/components/ModuleList";
import Tabs from "@/components/Tabs";
import {
  getAllocationTiers,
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
import { referenceAllocation } from "@/lib/allocation/allocation";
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
  const pe = market.valuation?.pe;
  const tiers = getAllocationTiers();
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
      href: `/etf/${e.code}/`,
      close: e.close,
      change_pct: e.change_pct ?? null,
      is_etf: true,
    };
  const ui = uiStrings(copy);
  const trackText = Object.fromEntries(
    Object.entries(ui).filter(
      ([k]) =>
        k.startsWith("track_") ||
        k.startsWith("pf_") ||
        k === "home_holdings_manage",
    ),
  );
  const asOf = (market.index?.as_of ?? market.generated_at)
    .slice(0, 10)
    .replaceAll("-", "/");
  const rules = getFeeRules();
  const pct = (v: number) => `${Number((v * 100).toFixed(4))}%`;
  const trackCard = (id: string, title: string, card: React.ReactNode) => (
    <GlassCard aria-labelledby={id} className="space-y-3">
      <Title
        id={id}
        title={t(copy, title)}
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
      {card}
    </GlassCard>
  );
  const photoModule = trackCard(
    "track-photo",
    "home_track_photo_title",
    <PhotoTracker quotes={quotes} asOf={asOf} text={trackText} rules={rules} />,
  );
  const manualModule = trackCard(
    "track-manual",
    "home_track_manual_title",
    <ManualTracker quotes={quotes} asOf={asOf} text={trackText} rules={rules} />,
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
        labels={[t(copy, "home_alloc_tab"), t(copy, "home_holdings_title")]}
        initial={1}
      >
        <HomeAllocation
          allocation={referenceAllocation(pe?.percentile, tiers)}
          tiers={tiers}
          zone={pe?.zone ? t(copy, `zone_full_${pe.zone}`) : null}
          copy={copy}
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
      </Tabs>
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
    track_photo: photoModule,
    track_manual: manualModule,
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
