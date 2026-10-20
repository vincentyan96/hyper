"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import StatusBadge, { type StatusLevel } from "@/components/StatusBadge";

export interface HoldingMeta {
  name: string;
  href: string;
  level: StatusLevel | null;
  badge: string | null;
  news: number;
  ex: { date: string; cash: number | null } | null;
}

const STORAGE_KEY = "portfolio-v2";

// Codes held, in first-added order, from the same browser storage the portfolio page uses.
function heldCodes(): string[] {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "[]",
    ) as unknown;
    if (!Array.isArray(parsed)) return [];
    const codes = parsed
      .map((l) => l as { code?: unknown; shares?: unknown })
      .filter(
        (l) =>
          typeof l.code === "string" &&
          typeof l.shares === "number" &&
          l.shares > 0,
      )
      .map((l) => l.code as string);
    return [...new Set(codes)];
  } catch {
    return [];
  }
}

// Home "my holdings" (spec 6.3): code and name only, never amounts or share counts.
export default function HomeHoldings({
  meta,
  text,
}: {
  meta: Record<string, HoldingMeta>;
  text: Record<
    "empty" | "empty_link" | "news" | "ex" | "ex_stock" | "no_ex" | "manage",
    string
  >;
}) {
  const [codes, setCodes] = useState<string[] | null>(null);

  useEffect(() => {
    const sync = () => setCodes(heldCodes());
    sync();
    // other tabs change storage; returning to this tab re-reads it
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  if (codes === null) return <div className="h-16" aria-hidden="true" />;
  const rows = codes.filter((c) => meta[c]);
  if (rows.length === 0)
    return (
      <Link
        href="/portfolio/"
        className="block rounded-xl bg-paper p-4 text-sm text-ink-soft hover:text-ink"
      >
        {text.empty}
        <span className="mt-1 block text-brand">{text.empty_link}</span>
      </Link>
    );
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-rule">
        {rows.map((code) => {
          const m = meta[code];
          const md = m.ex ? m.ex.date.slice(5).replace("-", "/") : "";
          return (
            <li key={code} className="space-y-1.5 py-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Link
                  href={m.href}
                  className="font-medium text-ink hover:text-brand"
                >
                  <span className="mr-1.5 text-sm tabular-nums text-muted">
                    {code}
                  </span>
                  {m.name}
                </Link>
                {m.level && m.badge && (
                  <StatusBadge level={m.level} text={m.badge} />
                )}
              </div>
              <p className="flex flex-wrap gap-x-3 text-xs tabular-nums text-muted">
                <span>{text.news.replace("{count}", String(m.news))}</span>
                <span>
                  {m.ex
                    ? m.ex.cash !== null
                      ? text.ex
                          .replace("{date}", md)
                          .replace(
                            "{cash}",
                            String(Math.round(m.ex.cash * 10000) / 10000),
                          )
                      : text.ex_stock.replace("{date}", md)
                    : text.no_ex}
                </span>
              </p>
            </li>
          );
        })}
      </ul>
      <Link
        href="/portfolio/"
        className="inline-block text-xs text-brand hover:underline"
      >
        {text.manage}
      </Link>
    </div>
  );
}
