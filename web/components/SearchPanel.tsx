"use client";

import { CornerDownLeft, Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import StockLogo from "@/components/StockLogo";
import { type SearchDoc, SEARCH_EVENT, search } from "@/lib/search";
import { loadWatchlist } from "@/lib/watchlist/store";

export type SearchText = Record<"open" | "placeholder" | "watch" | "pages" | "stocks" | "groups" | "count" | "none" | "failed" | "close", string>;

interface Row {
  id: string;
  href: string;
  title: string;
  note: string;
  logo?: string | null;
  /** a stock, drawn with its logo */
  stock?: boolean;
}

export const openSearch = () => window.dispatchEvent(new Event(SEARCH_EVENT));

// One search over the whole site, from any page: every listed company, the industries and the pages.
// Opens from the button beside the tab bar, the top bar, ⌘K / Ctrl+K or "/"; arrows and Enter work.
export default function SearchPanel({ text, pages }: { text: SearchText; pages: { href: string; title: string }[] }) {
  const router = useRouter();
  const path = usePathname();
  const { gateOpen } = useAuth();
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [doc, setDoc] = useState<SearchDoc | "failed" | null>(null);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const [watch, setWatch] = useState<string[]>([]);

  const open = useCallback(() => {
    const el = ref.current;
    if (!el || el.open) return;
    setQuery("");
    setAt(0);
    setWatch(loadWatchlist());
    el.showModal();
    input.current?.focus();
    setDoc((d) => (d === "failed" ? null : d));
    fetch("/search.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setDoc)
      .catch(() => setDoc((d) => d ?? "failed"));
  }, []);

  useEffect(() => {
    // not over the main screen: a modal <dialog> would lock it
    if (gateOpen) {
      ref.current?.close();
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as Element | null)?.closest?.("input, textarea, [contenteditable]");
      if ((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener(SEARCH_EVENT, open);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(SEARCH_EVENT, open);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, gateOpen]);
  useEffect(() => ref.current?.close(), [path]);

  const sections = useMemo(() => {
    const stockRow = ([code, name, logo]: SearchDoc["stocks"][number]): Row => ({ id: code, href: `/stock/${code}/`, title: name, note: code, logo, stock: true });
    const ready = doc && doc !== "failed" ? doc : null;
    const q = query.trim();
    const list: { title: string; rows: Row[] }[] = [];
    if (!q) {
      if (ready) list.push({ title: text.watch, rows: watch.map((c) => ready.stocks.find((s) => s[0] === c)).filter((s) => s !== undefined).slice(0, 5).map(stockRow) });
      list.push({ title: text.pages, rows: pages.map((p) => ({ id: p.href, href: p.href, title: p.title, note: "" })) });
    } else {
      if (ready) {
        const hit = search(ready, q);
        list.push({ title: text.stocks, rows: hit.stocks.map(stockRow) });
        list.push({ title: text.groups, rows: hit.groups.map(([key, name, count]) => ({ id: key, href: `/industry/${key}/`, title: name, note: text.count.replace("{count}", String(count)) })) });
      }
      list.push({ title: text.pages, rows: pages.filter((p) => p.title.includes(q)).map((p) => ({ id: p.href, href: p.href, title: p.title, note: "" })) });
    }
    return list.filter((s) => s.rows.length);
  }, [doc, query, watch, pages, text]);
  const rows = sections.flatMap((s) => s.rows);
  const current = rows[Math.min(at, rows.length - 1)];

  const go = (row: Row) => {
    ref.current?.close();
    router.push(row.href);
  };
  return (
    <dialog
      ref={ref}
      aria-label={text.open}
      className="search-panel"
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex items-center gap-3 border-b border-rule px-5">
          <Search size={20} aria-hidden="true" className="shrink-0 text-muted" />
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls="search-results"
            aria-activedescendant={current ? `search-${current.id}` : undefined}
            aria-label={text.placeholder}
            placeholder={text.placeholder}
            autoComplete="off"
            enterKeyHint="go"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setAt(0);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return; // still choosing a Chinese character
              const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
              if (step && rows.length) {
                e.preventDefault();
                const next = (Math.min(at, rows.length - 1) + step + rows.length) % rows.length;
                setAt(next);
                document.getElementById(`search-${rows[next].id}`)?.scrollIntoView({ block: "nearest" });
              } else if (e.key === "Enter" && current) {
                e.preventDefault();
                go(current);
              }
            }}
            className="h-16 min-w-0 flex-1 bg-transparent text-[19px] text-ink outline-none placeholder:text-muted"
          />
          <button type="button" onClick={() => ref.current?.close()} className="shrink-0 py-3 text-[15px] text-brand">
            {text.close}
          </button>
        </div>
        <div id="search-results" role="listbox" aria-label={text.open} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-4">
          {sections.map((s) => (
            <div key={s.title} role="group" aria-label={s.title}>
              <p className="px-3 pb-1 pt-3 text-[13px] font-medium text-muted">{s.title}</p>
              {s.rows.map((row) => {
                const on = row === current;
                return (
                  <div
                    key={row.id}
                    id={`search-${row.id}`}
                    role="option"
                    aria-selected={on}
                    onPointerMove={() => setAt(rows.indexOf(row))}
                    onClick={() => go(row)}
                    className={`flex min-h-13 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 ${on ? "bg-ink/[0.07] dark:bg-white/[0.1]" : ""}`}
                  >
                    {row.stock && <StockLogo name={row.title} logo={row.logo} size={34} />}
                    <span className="min-w-0 flex-1 truncate text-[17px] font-medium text-ink">{row.title}</span>
                    <span className="shrink-0 text-[13px] tabular-nums text-muted">{row.note}</span>
                    {on && <CornerDownLeft size={15} aria-hidden="true" className="hidden shrink-0 text-muted sm:block" />}
                  </div>
                );
              })}
            </div>
          ))}
          {!doc && (
            <div aria-hidden="true" className="space-y-2 p-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-11 rounded-2xl" />
              ))}
            </div>
          )}
          {doc && query.trim() !== "" && rows.length === 0 && (
            <p role="status" className="px-3 py-10 text-center text-[15px] text-muted">
              {doc === "failed" ? text.failed : text.none.replace("{query}", query.trim())}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
