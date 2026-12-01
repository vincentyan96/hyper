"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { loadHoldings, onHoldingsChange } from "@/lib/portfolio/store";
import type { StockBrief } from "@/lib/types";

// AI assistant "持股每日重點": the facts of the latest trading day for each code in this browser's
// holdings. Codes with events come first; the rest are folded into one line with their close.
export default function DailyBrief({
  stocks,
  text,
}: {
  stocks: Record<string, StockBrief>;
  text: Record<"empty" | "empty_link" | "quiet" | "ai", string>;
}) {
  const [codes, setCodes] = useState<string[] | null>(null);

  useEffect(() => {
    const sync = () => setCodes(loadHoldings().map((h) => h.code));
    sync();
    return onHoldingsChange(sync);
  }, []);

  if (codes === null) return <div className="h-16" aria-hidden="true" />;
  const rows = codes.filter((c) => stocks[c]);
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

  const active = rows.filter((c) => stocks[c].events.length > 0);
  const quiet = rows.filter((c) => stocks[c].events.length === 0);
  return (
    <div className="space-y-4">
      {active.length > 0 && (
        <ul className="divide-y divide-rule">
          {active.map((code) => {
            const s = stocks[code];
            return (
              <li key={code} className="space-y-2 py-3">
                <Header code={code} s={s} />
                <ul className="space-y-2">
                  {s.events.map((e, i) => (
                    <li
                      key={i}
                      className="rounded-lg bg-paper px-3 py-2 text-sm leading-relaxed text-ink"
                    >
                      {e.text}
                      {e.summary && e.summary.length > 0 && (
                        <span className="mt-1.5 block space-y-0.5 text-[13px] text-ink-soft">
                          <span className="block text-xs text-muted">{text.ai}</span>
                          {e.summary.map((line, j) => (
                            <span key={j} className="block">
                              {line}
                            </span>
                          ))}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
      {quiet.length > 0 && (
        <details className="group rounded-xl bg-paper px-3 py-2">
          <summary className="cursor-pointer py-1 text-sm text-ink-soft hover:text-ink">
            {text.quiet.replace("{n}", String(quiet.length))}
          </summary>
          <ul className="divide-y divide-rule">
            {quiet.map((code) => (
              <li key={code} className="py-2.5">
                <Header code={code} s={stocks[code]} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Header({ code, s }: { code: string; s: StockBrief }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      {s.href ? (
        <Link href={s.href} className="font-medium text-ink hover:text-brand">
          <span className="mr-1.5 text-sm tabular-nums text-muted">{code}</span>
          {s.name}
        </Link>
      ) : (
        <span className="font-medium text-ink">
          <span className="mr-1.5 text-sm tabular-nums text-muted">{code}</span>
          {s.name}
        </span>
      )}
      {s.price && (
        <span className="text-xs tabular-nums text-ink-soft">{s.price}</span>
      )}
    </div>
  );
}
