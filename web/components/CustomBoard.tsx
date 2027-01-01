"use client";

import { LayoutGrid, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";

import CustomPicker from "@/components/CustomPicker";
import FigureCell from "@/components/FigureCell";
import GlassCard from "@/components/GlassCard";
import type { ModuleItem } from "@/components/ModuleList";
import ScopeArt from "@/components/ScopeArt";
import { MAX_ITEMS, layout, parseItem, toggleItem } from "@/lib/custom/items";
import { stockModules } from "@/lib/custom/stockFigures";
import { useCustom, useStock } from "@/lib/custom/useCustom";
import { useFlags } from "@/lib/flags";
import { formatNumber, formatPercent } from "@/lib/format";
import { CHIPS_STORE_DAYS } from "@/lib/kline/indicators";
import type { Figure, FigureModule, Tr } from "@/lib/metrics/figures";
import { useFlip } from "@/lib/useFlip";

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
  { id: "home", title: "nav_short_home" },
  { id: "market", title: "nav_short_market" },
  { id: "etf", title: "nav_short_etfs" },
  { id: "stock", title: "nav_short_stocks" },
] as const;

const fill = (s: string, v?: Record<string, string | number>) => (v ? s.replace(/\{(\w+)\}/g, (m, k: string) => String(v[k] ?? m)) : s);

// 客製化 (spec C1): one button opens the four pages' modules; what the reader picks is laid out by
// lib/custom/items.ts. Home and market modules are the real ones; a stock's module shows its key
// figures and opens the stock page, with the K-line drawn in place.
export default function CustomBoard({ catalogue, text }: { catalogue: Catalogue; text: Record<string, string> }) {
  const { items, save } = useCustom();
  const flags = useFlags();
  // the ETF list is offered only while its pages are open
  const scopes = SCOPES.filter((s) => s.id !== "etf" || flags.etf);
  const columns = scopes.length === 3 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4";
  const [scope, setScope] = useState<Scope | null>(null);
  const [editing, setEditing] = useState(false);
  // counts the refused taps, so each one shakes the line that says why
  const [full, setFull] = useState(0);
  const { item, capture } = useFlip();
  const tr: Tr = useMemo(() => (k, v) => fill(text[k] ?? k, v), [text]);

  if (items === null) return <div className="h-40" aria-hidden="true" />;
  const toggle = (id: string) => {
    const next = toggleItem(items, id);
    setFull((n) => (next.full ? n + 1 : 0));
    if (next.full) return;
    capture();
    save(next.items);
  };
  const open = () => {
    capture();
    setEditing(true);
  };
  const close = () => {
    capture();
    setEditing(false);
    setScope(null);
    setFull(0);
  };

  return (
    <>
      {items.length === 0 && !editing && (
        <div className="space-y-8 pb-2">
          <div>
            <p className="hero-line text-ink">{tr("custom_empty_title")}</p>
            <p className="mt-3 text-[17px] leading-relaxed text-muted">{tr("custom_empty")}</p>
          </div>
          <div aria-hidden="true" className={`grid gap-3 ${columns}`}>
            {scopes.map(({ id }, i) => (
              <span key={id} className="flex aspect-[4/3] items-center justify-center rounded-[28px] bg-surface">
                <ScopeArt scope={id} index={i} />
              </span>
            ))}
          </div>
        </div>
      )}
      {!editing ? (
        <button type="button" onClick={open} className="flex min-h-14 w-full sm:w-fit sm:px-12 items-center justify-center gap-2.5 rounded-full bg-ink px-5 text-[17px] font-semibold tracking-tight text-surface">
          <LayoutGrid size={20} strokeWidth={2} aria-hidden="true" />
          {tr(items.length ? "custom_edit_more" : "custom_edit")}
        </button>
      ) : (
        <GlassCard aria-label={tr("custom_edit")} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p key={full} aria-live="polite" className={`text-sm ${full ? "nudge " : ""}${full ? "font-semibold text-brand" : "text-ink-soft"}`}>
              {tr(full ? "custom_full" : "custom_count", { n: items.length, max: MAX_ITEMS })}
            </p>
            <button type="button" onClick={close} className="min-h-11 rounded-full bg-button px-5 text-sm font-semibold text-on-button">
              {tr("custom_done")}
            </button>
          </div>
          <div role="group" aria-label={tr("custom_scope")} className={`grid gap-2 ${columns}`}>
            {scopes.map(({ id, title }, i) => {
              const on = scope === id;
              return (
                <button key={id} type="button" aria-pressed={on} onClick={() => setScope(on ? null : id)} className={`flex min-h-28 flex-col justify-between rounded-2xl bg-paper p-3.5 text-left text-ink ring-inset ${on ? "ring-2 ring-brand" : "ring-1 ring-rule"}`}>
                  <span className="self-end">
                    <ScopeArt scope={id} index={i} />
                  </span>
                  <span className="text-[17px] font-semibold tracking-tight">{tr(title)}</span>
                </button>
              );
            })}
          </div>
          {scope && <CustomPicker key={scope} scope={scope} catalogue={catalogue} items={items} toggle={toggle} tr={tr} />}
        </GlassCard>
      )}
      <div className="grid grid-cols-2 gap-4">
        {layout(items).map(({ id, span }, i) => (
          <div key={id} ref={item(id)} className={`relative min-w-0 ${span === 2 ? "col-span-2" : ""}`}>
            <Item id={id} catalogue={catalogue} text={text} tr={tr} />
            {editing && (
              <button type="button" aria-label={tr("custom_remove", { n: i + 1 })} onClick={() => toggle(id)} className="pop-in absolute -right-1.5 -top-1.5 z-10 flex size-8 items-center justify-center rounded-full bg-ink text-surface shadow-md">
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
  if (stock === null) return <div className="skeleton h-24 rounded-[28px]" aria-hidden="true" />;
  if (stock === "failed")
    return (
      <GlassCard tile className="p-4 text-sm text-muted">
        {name}：{tr("custom_load_failed")}
      </GlassCard>
    );
  // 財務風險 was folded into 財報健檢, which has the same figures under the same ids
  const mod = stockModules(stock, tr).find((m) => m.id === (module === "finance" ? "health" : module));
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
