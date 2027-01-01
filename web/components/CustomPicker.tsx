"use client";

import { Check, ChevronDown, Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { type Catalogue, type Scope, quoteFigure } from "@/components/CustomBoard";
import { figureTone } from "@/components/FigureCell";
import { stockModules } from "@/lib/custom/stockFigures";
import { useStock } from "@/lib/custom/useCustom";
import type { Figure, FigureModule, Tr } from "@/lib/metrics/figures";
import { loadHoldings } from "@/lib/portfolio/store";
import { loadWatchlist } from "@/lib/watchlist/store";

const MAX_RESULTS = 12;

// The list behind each of the four buttons on the 客製化 page: every module, and inside it every
// single figure. A stock is chosen first; its own modules follow.
export default function CustomPicker({ scope, catalogue, items, toggle, tr }: {
  scope: Scope;
  catalogue: Catalogue;
  items: string[];
  toggle: (id: string) => void;
  tr: Tr;
}) {
  const props = { items, toggle, tr };
  if (scope === "stock") return <StockPicker catalogue={catalogue} {...props} />;
  if (scope === "etf")
    return (
      <ul className="grid max-h-[24rem] grid-cols-2 gap-1.5 overflow-y-auto overscroll-contain">
        {catalogue.etfs.map((e) => (
          <Choice key={e.code} id={`etf/${e.code}`} figure={quoteFigure(e)} {...props} />
        ))}
      </ul>
    );
  const modules = scope === "home" ? catalogue.home : catalogue.market;
  return (
    <ul className="space-y-1.5">
      {modules.map((m) => (
        <ModuleRow key={m.id} path={`${scope}/${m.id}`} title={m.title} figures={scope === "market" ? (catalogue.figures[m.id as FigureModule] ?? []) : []} {...props} />
      ))}
    </ul>
  );
}

type Shared = { items: string[]; toggle: (id: string) => void; tr: Tr };

function Mark({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full ${on ? "bg-button text-on-button" : "text-muted ring-1 ring-inset ring-rule"}`}>
      {on ? <Check size={14} /> : <Plus size={14} />}
    </span>
  );
}

function Choice({ id, figure: f, items, toggle }: { id: string; figure: Figure } & Shared) {
  const on = items.includes(id);
  return (
    <li className="min-w-0">
      <button type="button" aria-pressed={on} onClick={() => toggle(id)} className={`flex h-full min-h-14 w-full items-start gap-2 rounded-lg bg-surface p-2.5 text-left ring-1 ring-inset ${on ? "ring-2 ring-brand" : "ring-rule"}`}>
        <span className="min-w-0 flex-1">
          <span className="block text-xs leading-snug text-ink-soft">{f.label}</span>
          <span className={`block truncate text-sm font-semibold tabular-nums ${figureTone(f.sign)}`}>
            {f.value}
            {f.unit && <span className="ml-0.5 text-xs font-medium">{f.unit}</span>}
          </span>
          {f.sub && <span className="block truncate text-xs tabular-nums text-muted">{f.sub}</span>}
        </span>
        <Mark on={on} />
      </button>
    </li>
  );
}

/** One module: add all of it with the button, or open it for its single figures. */
function ModuleRow({ path, title, figures, items, toggle, tr }: { path: string; title: string; figures: Figure[] } & Shared) {
  const [open, setOpen] = useState(false);
  const on = items.includes(path);
  const inside = items.filter((i) => i.startsWith(`${path}/`)).length;
  const sections = [...new Set(figures.map((f) => f.section))];
  return (
    <li className="rounded-xl bg-paper">
      <div className="flex items-center gap-2 p-2 pl-3">
        <button type="button" aria-expanded={open} disabled={!figures.length} onClick={() => setOpen(!open)} className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 text-left">
          <span className="truncate text-[15px] font-medium text-ink">{title}</span>
          {figures.length > 0 && (
            <span className="flex shrink-0 items-center text-xs text-muted">
              {tr("custom_singles")}
              {inside > 0 && <span className="ml-1 font-semibold text-brand">{inside}</span>}
              <ChevronDown size={14} aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`} />
            </span>
          )}
        </button>
        <button type="button" aria-pressed={on} aria-label={`${title} ${tr("custom_whole")}`} onClick={() => toggle(path)} className="flex min-h-11 shrink-0 items-center gap-1.5 pl-1 text-xs text-ink-soft">
          {tr("custom_whole")}
          <Mark on={on} />
        </button>
      </div>
      {open && (
        <div className="max-h-[22rem] space-y-3 overflow-y-auto overscroll-contain px-2 pb-2">
          {sections.map((s) => (
            <section key={s}>
              {sections.length > 1 && <h3 className="mb-1.5 px-1 text-xs font-medium text-muted">{s}</h3>}
              <ul className="grid grid-cols-2 gap-1.5">
                {figures.filter((f) => f.section === s && (!f.retired || items.includes(`${path}/${f.id}`))).map((f) => (
                  <Choice key={f.id} id={`${path}/${f.id}`} figure={f} items={items} toggle={toggle} tr={tr} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </li>
  );
}

function StockPicker({ catalogue, items, toggle, tr }: { catalogue: Catalogue } & Shared) {
  const [code, setCode] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const stock = useStock(code);
  // the reader's own stocks first
  const own = useMemo(() => {
    const codes = new Set([...loadWatchlist(), ...loadHoldings().map((h) => h.code)]);
    return catalogue.stocks.filter((s) => codes.has(s.code));
  }, [catalogue.stocks]);
  const q = query.trim();
  const found = q ? catalogue.stocks.filter((s) => s.code.startsWith(q) || s.name.includes(q)).slice(0, MAX_RESULTS) : own.slice(0, MAX_RESULTS);
  const shared = { items, toggle, tr };

  if (code) {
    const name = catalogue.stocks.find((s) => s.code === code)?.name ?? code;
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[15px] font-semibold text-ink">
            {name} <span className="text-xs font-normal tabular-nums text-muted">{code}</span>
          </p>
          <button type="button" onClick={() => setCode(null)} className="min-h-11 px-2 text-sm text-brand">
            {tr("custom_change_stock")}
          </button>
        </div>
        {stock === null ? (
          <div className="h-40 skeleton rounded-xl" aria-hidden="true" />
        ) : stock === "failed" ? (
          <p className="text-sm text-ink-soft">{tr("custom_load_failed")}</p>
        ) : (
          <ul className="space-y-1.5">
            {stockModules(stock, tr).map((m) => (
              <ModuleRow key={m.id} path={`stock/${code}/${m.id}`} title={m.title} figures={m.figures} {...shared} />
            ))}
          </ul>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={tr("custom_search")} placeholder={tr("custom_search")} className="h-12 w-full rounded-xl border border-rule bg-paper px-3 text-base text-ink placeholder:text-muted" />
      {!q && own.length > 0 && <p className="text-xs text-muted">{tr("custom_pick_stock")}</p>}
      {q && found.length === 0 && <p className="text-sm text-ink-soft">{tr("custom_search_none")}</p>}
      <ul className="grid grid-cols-2 gap-1.5">
        {found.map((s) => (
          <li key={s.code}>
            <button type="button" onClick={() => setCode(s.code)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-paper px-3 text-left text-[15px] text-ink">
              <span className="truncate">{s.name}</span>
              <span className="text-xs tabular-nums text-muted">{s.code}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
