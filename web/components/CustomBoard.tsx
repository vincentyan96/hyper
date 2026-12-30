"use client";

import { ChartCandlestick, House, Layers, TrendingUp, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";

import CustomPicker from "@/components/CustomPicker";
import FigureCell from "@/components/FigureCell";
import GlassCard from "@/components/GlassCard";
import type { ModuleItem } from "@/components/ModuleList";
import { MAX_ITEMS, layout, parseItem, toggleItem } from "@/lib/custom/items";
import { stockModules } from "@/lib/custom/stockFigures";
import { useCustom, useStock } from "@/lib/custom/useCustom";
import { useFlags } from "@/lib/flags";
import { formatNumber, formatPercent } from "@/lib/format";
import { CHIPS_STORE_DAYS } from "@/lib/kline/indicators";
import type { Figure, FigureModule, Tr } from "@/lib/metrics/figures";

const KChart = dynamic(() => import("@/components/KChart"), { ssr: false, loading: () => <div className="h-[26rem]" /> });

export type Scope = "home" | "market" | "etf" | "stock";
export interface Quote {
  code: string;
  name: string;
  close: number;
  change_pct: number | null;
}
export interface Catalogue {
  /** whole modules, rendered by the server exactly as on their own pages */
  home: ModuleItem[];
  market: ModuleItem[];
  figures: Record<FigureModule, Figure[]>;
  stocks: Quote[];
  etfs: Quote[];
}

const SCOPES = [
  { id: "home", icon: House, title: "nav_short_home" },
  { id: "market", icon: TrendingUp, title: "nav_short_market" },
  { id: "etf", icon: Layers, title: "nav_short_etfs" },
  { id: "stock", icon: ChartCandlestick, title: "nav_short_stocks" },
] as const;

const fill = (s: string, v?: Record<string, string | number>) => (v ? s.replace(/\{(\w+)\}/g, (m, k: string) => String(v[k] ?? m)) : s);

// 客製化 (spec C1): one button opens the four pages' modules; what the reader picks is laid out by
// lib/custom/items.ts. Home and market modules are the real ones; a stock's module shows its key
// figures and opens the stock page, with the K-line drawn in place.
export default function CustomBoard({ catalogue, text }: { catalogue: Catalogue; text: Record<string, string> }) {
  const { items, save } = useCustom();
  const flags = useFlags();
  const [scope, setScope] = useState<Scope | null>(null);
  const [editing, setEditing] = useState(false);
  const [full, setFull] = useState(false);
  const tr: Tr = useMemo(() => (k, v) => fill(text[k] ?? k, v), [text]);

  if (items === null) return <div className="h-40" aria-hidden="true" />;
  const toggle = (id: string) => {
    const next = toggleItem(items, id);
    setFull(next.full);
    if (!next.full) save(next.items);
  };
  const close = () => {
    setEditing(false);
    setScope(null);
    setFull(false);
  };

  return (
    <>
      {!editing ? (
        <button type="button" onClick={() => setEditing(true)} className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand px-5 text-base font-semibold text-white">
          {tr(items.length ? "custom_edit_more" : "custom_edit")}
        </button>
      ) : (
        <GlassCard aria-label={tr("custom_edit")} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p aria-live="polite" className={`text-sm ${full ? "font-semibold text-brand" : "text-ink-soft"}`}>
              {tr(full ? "custom_full" : "custom_count", { n: items.length, max: MAX_ITEMS })}
            </p>
            <button type="button" onClick={close} className="min-h-11 rounded-full bg-brand px-5 text-sm font-semibold text-white">
              {tr("custom_done")}
            </button>
          </div>
          <div role="group" aria-label={tr("custom_scope")} className="grid grid-cols-4 gap-2">
            {SCOPES.map(({ id, icon: Icon, title }) => {
              const closed = id === "etf" && !flags.etf;
              const on = scope === id;
              return (
                <button key={id} type="button" aria-pressed={on} disabled={closed} onClick={() => setScope(on ? null : id)} className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl text-sm font-medium ${on ? "bg-ink text-surface" : "bg-paper text-ink"} disabled:opacity-40`}>
                  <Icon size={22} aria-hidden="true" />
                  {tr(title)}
                </button>
              );
            })}
          </div>
          {!flags.etf && <p className="text-xs text-muted">ETF：{tr("etf_closed")}</p>}
          {scope && <CustomPicker key={scope} scope={scope} catalogue={catalogue} items={items} toggle={toggle} tr={tr} />}
        </GlassCard>
      )}
      {items.length === 0 && !editing && <p className="px-1 text-center text-sm text-ink-soft">{tr("custom_empty")}</p>}
      <div className="market-page grid grid-cols-2 gap-3">
        {layout(items).map(({ id, span }, i) => (
          <div key={id} className={`relative min-w-0 ${span === 2 ? "col-span-2" : ""}`}>
            <Item id={id} catalogue={catalogue} text={text} tr={tr} />
            {editing && (
              <button type="button" aria-label={tr("custom_remove", { n: i + 1 })} onClick={() => toggle(id)} className="absolute -right-1.5 -top-1.5 z-10 flex size-8 items-center justify-center rounded-full bg-ink text-surface shadow-md">
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

function Tile({ href, from, figure, empty }: { href: string; from: string; figure?: Figure; empty: string }) {
  return (
    <GlassCard tile className="h-full">
      <Link href={href} className="block h-full min-h-24 p-4">
        <span className="mb-1.5 block truncate text-xs text-ink-soft">{from}</span>
        {figure ? <FigureCell figure={figure} /> : <span className="text-sm text-muted">{empty}</span>}
      </Link>
    </GlassCard>
  );
}

function Item({ id, catalogue, text, tr }: { id: string; catalogue: Catalogue; text: Record<string, string>; tr: Tr }) {
  const item = parseItem(id);
  const missing = (
    <GlassCard tile className="p-4 text-sm text-muted">
      {tr("custom_no_data")}
    </GlassCard>
  );
  if (!item) return missing;
  if (item.scope === "home") return catalogue.home.find((m) => m.id === item.module)?.node ?? missing;
  if (item.scope === "etf") {
    const e = catalogue.etfs.find((x) => x.code === item.code);
    return e ? <Tile href={`/etf/${e.code}/`} from={e.code} figure={quoteFigure(e)} empty="" /> : missing;
  }
  if (item.scope === "stock") return <StockItem {...item} catalogue={catalogue} text={text} tr={tr} />;
  const mod = catalogue.market.find((m) => m.id === item.module);
  if (!mod) return missing;
  if (!item.figure) return mod.node;
  const figure = catalogue.figures[item.module as FigureModule]?.find((f) => f.id === item.figure);
  return <Tile href={`/market/#${MARKET_ANCHOR[item.module] ?? item.module}`} from={mod.title} figure={figure} empty={tr("custom_no_data")} />;
}

/** element ids on the market page that differ from the module id */
const MARKET_ANCHOR: Record<string, string> = { week: "events", industry_map: "industry-map", industry_track: "industry-track" };

export const quoteFigure = (q: Quote): Figure => ({
  id: q.code,
  section: "",
  label: q.name,
  value: formatNumber(q.close),
  ...(q.change_pct !== null && { sub: `${q.change_pct > 0 ? "+" : ""}${formatPercent(q.change_pct)}`, subSign: q.change_pct }),
});

function StockItem({ code, module, figure, catalogue, text, tr }: { code: string; module: string; figure?: string; catalogue: Catalogue; text: Record<string, string>; tr: Tr }) {
  const stock = useStock(code);
  const name = catalogue.stocks.find((s) => s.code === code)?.name ?? code;
  if (stock === null) return <GlassCard tile className="h-24" aria-hidden="true" />;
  if (stock === "failed")
    return (
      <GlassCard tile className="p-4 text-sm text-muted">
        {name}：{tr("custom_load_failed")}
      </GlassCard>
    );
  const mod = stockModules(stock, tr).find((m) => m.id === module);
  if (!mod) return null;
  if (figure) return <Tile href={mod.href} from={`${name}・${mod.title}`} figure={mod.figures.find((f) => f.id === figure)} empty={tr("custom_no_data")} />;
  return (
    <GlassCard aria-label={`${name} ${mod.title}`} className="space-y-3">
      <div className="section-title flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 truncate text-base font-semibold text-ink">
          {name}・{mod.title}
        </h2>
        <Link href={mod.href} className="shrink-0 text-sm text-brand hover:underline">
          {tr("custom_open")} ›
        </Link>
      </div>
      {module === "kline" ? (
        <KChart code={code} text={text} foreignDays={CHIPS_STORE_DAYS} />
      ) : mod.figures.length ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          {mod.figures.map((f) => (
            <li key={f.id} className="min-w-0">
              <FigureCell figure={f} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="line-clamp-3 text-sm text-ink-soft">{mod.line ?? tr("custom_open")}</p>
      )}
    </GlassCard>
  );
}
