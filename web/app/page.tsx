import Link from "next/link";

import Change from "@/components/Change";
import HomeHoldings, { type HoldingMeta } from "@/components/HomeHoldings";
import HomeSearch from "@/components/HomeSearch";
import { ChevronRight } from "@/components/Icons";
import InfoTip from "@/components/InfoTip";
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
import type { Copy } from "@/lib/types";

function Info({
  copy,
  source,
  date,
  children,
}: {
  copy: Copy;
  source: string;
  date?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <InfoTip
      label={t(copy, "info_label")}
      disclaimer={t(copy, "info_disclaimer")}
    >
      {children}
      {date && <span className="block">{t(copy, "info_date", { date })}</span>}
      <span className="block">
        {t(copy, "info_source", { source: t(copy, source) })}
      </span>
    </InfoTip>
  );
}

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
  const src = Object.fromEntries(MODULES.home.map((m) => [m.id, m.source]));
  const etfGroup = t(copy, "portfolio_etf_group");
  const searchItems = [
    ...stocks.map((s) => ({
      code: s.code,
      name: s.name,
      href: `/stock/${s.code}/`,
      tag: s.industry,
    })),
    ...etfs.map((e) => ({
      code: e.code,
      name: e.name,
      href: `/etf/${e.code}/`,
      tag: etfGroup,
    })),
  ];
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
  const nextMacro = market.events_3m.find(
    (e) => e.kind === "macro" && e.name.startsWith("美國"),
  );

  const indexModule = index && (
    <div className="flex items-center gap-2 rounded-[1.375rem] bg-surface py-3 pl-4 pr-3 shadow-[0_1px_2px_rgb(20_23_31/0.04),0_12px_32px_-18px_rgb(20_23_31/0.22)]">
      <Link
        href="/market/"
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1"
      >
        <span className="text-xs text-muted">{t(copy, "snapshot_index")}</span>
        <span className="font-display text-xl font-semibold tabular-nums text-ink">
          {formatNumber(index.close)}
        </span>
        <Change
          value={index.change}
          text={`${formatNumber(Math.abs(index.change ?? 0))}（${formatPercent(Math.abs(index.change_pct ?? 0))}）`}
        />
        {pe?.status && (
          <StatusBadge
            level={pe.status.level}
            text={`${t(copy, "hero_valuation")} ${pe.status.badge}`}
          />
        )}
      </Link>
      <Info copy={copy} source={src.index} date={index.as_of}>
        <span className="block">
          {t(copy, "home_index_info", {
            low: formatPercent(market.low_below),
            high: formatPercent(market.high_above),
          })}
        </span>
      </Info>
      <ChevronRight size={18} className="shrink-0 text-muted" />
    </div>
  );

  const holdingsModule = (
    <section aria-labelledby="holdings" className="space-y-3">
      <Title
        id="holdings"
        title={t(copy, "home_holdings_title")}
        info={
          <Info copy={copy} source={src.holdings}>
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
    </section>
  );

  const newsModule = (
    <section aria-labelledby="news" className="space-y-4">
      <Title
        id="news"
        title={t(copy, "home_news_title")}
        aside={updated && t(copy, "home_news_updated", { time: updated })}
        info={
          <Info copy={copy} source={src.news}>
            <span className="block">{t(copy, "home_news_note")}</span>
          </Info>
        }
      />
      <Tabs labels={[t(copy, "home_news_tw"), t(copy, "home_news_us")]}>
        {news.tw.length === 0 ? (
          <p className="text-ink-soft">{t(copy, "home_news_none")}</p>
        ) : (
          <ul className="divide-y divide-rule">
            {news.tw.map((n) => (
              <li
                key={`${n.code}-${n.date}-${n.time}`}
                className="space-y-1.5 py-3"
              >
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                  <Link
                    href={`/stock/${n.code}/`}
                    className="rounded-full bg-stock/10 px-2 py-0.5 font-medium text-stock hover:bg-stock/20"
                  >
                    {n.code} {n.name}
                  </Link>
                  <span>{n.industry}</span>
                  <span className="tabular-nums">
                    {md(n.date)} {n.time.slice(0, 5)}
                  </span>
                  {n.summary && (
                    <span className="rounded border border-rule px-1 text-[11px]">
                      {t(copy, "news_ai")}
                    </span>
                  )}
                </p>
                <p className="line-clamp-3 whitespace-pre-line text-[15px] leading-relaxed text-ink">
                  {n.summary ?? n.subject}
                </p>
                <p className="flex flex-wrap gap-x-3 text-xs text-muted">
                  <span>
                    {t(copy, "home_news_source", {
                      source: t(copy, "home_news_source_tw"),
                    })}
                  </span>
                  <Link
                    href={`/stock/${n.code}/#news`}
                    className="text-brand hover:underline"
                  >
                    {t(copy, "home_news_original")}
                  </Link>
                </p>
              </li>
            ))}
          </ul>
        )}
        {news.us.length === 0 ? (
          <p className="text-ink-soft">
            {t(copy, "home_news_us_none")}
            {nextMacro && (
              <span className="mt-1 block text-sm text-muted">
                {t(copy, "home_news_us_next", {
                  date: md(nextMacro.date),
                  weekday: nextMacro.weekday,
                  name: nextMacro.name,
                })}
              </span>
            )}
          </p>
        ) : (
          <ul className="divide-y divide-rule">
            {news.us.map((n) => (
              <li key={n.link} className="space-y-1.5 py-3">
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                  <Link
                    href="/market/"
                    className="rounded-full bg-market/10 px-2 py-0.5 font-medium text-market hover:bg-market/20"
                  >
                    {t(copy, "home_news_macro")}
                  </Link>
                  <span className="tabular-nums">
                    {md(n.published)} {n.published.slice(11, 16)}
                  </span>
                </p>
                <p className="text-[15px] leading-relaxed text-ink">
                  {n.summary}
                </p>
                <p className="flex flex-wrap gap-x-3 text-xs text-muted">
                  <span>
                    {t(copy, "home_news_source", { source: n.source })}
                  </span>
                  <a
                    href={n.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand hover:underline"
                  >
                    {t(copy, "home_news_us_original")}
                  </a>
                </p>
              </li>
            ))}
          </ul>
        )}
      </Tabs>
    </section>
  );

  const nodes: Record<string, React.ReactNode> = {
    index: indexModule,
    holdings: holdingsModule,
    news: newsModule,
  };
  return (
    <div className="space-y-5">
      <header className="page-hero space-y-4">
        <h1 className="text-[22px] font-semibold leading-snug tracking-tight text-ink sm:text-[26px]">
          {t(copy, "home_title")}
        </h1>
        <HomeSearch
          items={searchItems}
          placeholder={t(copy, "home_search_placeholder")}
          label={t(copy, "search_label")}
          empty={t(copy, "home_search_empty")}
        />
      </header>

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
          up: t(copy, "module_up"),
          down: t(copy, "module_down"),
          hint: t(copy, "module_hint"),
        }}
      />

      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </div>
  );
}
