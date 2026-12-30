"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import Footnote from "@/components/Footnote";
import type { TrackerQuote } from "@/components/HoldingsTracker";
import { formatNumber, formatPercent } from "@/lib/format";
import { type Mover, movers } from "@/lib/portfolio/movers";
import { useAllHoldings } from "@/lib/portfolio/useHoldings";
import type { BriefEvent, DailyBrief as Brief, StockBrief } from "@/lib/types";

const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? `{${k}}`));
/** holdings shown in full; the rest are folded */
const SHOWN = 5;

// AI 助理持股整理 (home, AI1): the holding that rose most and the one that pulled the total down most
// on the latest trading day, then each holding's points. The per-stock summaries are written once a
// day for every stock and shared by all readers; this browser picks out its own holdings, which are
// never uploaded.
export default function DailyBrief({
  quotes,
  text,
  disclaimer,
}: {
  quotes: Record<string, TrackerQuote>;
  /** copy keys assistant_brief_* */
  text: Record<string, string>;
  disclaimer: string;
}) {
  const holdings = useAllHoldings();
  const [brief, setBrief] = useState<Brief | null>(null);
  const [failed, setFailed] = useState(false);
  const any = (holdings?.length ?? 0) > 0;

  useEffect(() => {
    if (!any) return;
    let live = true;
    fetch("/data/daily_brief.json")
      .then((r) => (r.ok ? (r.json() as Promise<Brief>) : Promise.reject(new Error(String(r.status)))))
      .then((b) => live && setBrief(b))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [any]);

  if (holdings === null) return <div className="h-16" aria-hidden="true" />;
  if (!any)
    return (
      <Link href="/#tracking" className="block rounded-xl bg-paper p-4 text-sm text-ink-soft hover:text-ink">
        {text.assistant_brief_empty}
        <span className="mt-1 block text-brand">{text.assistant_brief_empty_link}</span>
      </Link>
    );
  if (failed) return <p className="rounded-xl bg-paper p-4 text-sm text-ink-soft">{text.assistant_brief_failed}</p>;
  if (!brief) return <div className="h-32 animate-pulse rounded-xl bg-paper" aria-hidden="true" />;

  const { best, worst } = movers(holdings, quotes);
  // stocks with an event of the day first, in the order of the list otherwise
  const codes = holdings.map((h) => h.code).filter((c) => brief.stocks[c]);
  const rows = [...codes].sort(
    (a, b) => Number(brief.stocks[b].events.length > 0) - Number(brief.stocks[a].events.length > 0),
  );
  const missing = holdings.length - rows.length;
  const row = (code: string) => <Row key={code} code={code} s={brief.stocks[code]} text={text} />;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <Tile label={text.assistant_brief_best} none={text.assistant_brief_best_none} m={best} quotes={quotes} />
        <Tile label={text.assistant_brief_worst} none={text.assistant_brief_worst_none} m={worst} quotes={quotes} />
      </div>
      <ul className="divide-y divide-rule">{rows.slice(0, SHOWN).map(row)}</ul>
      {rows.length > SHOWN && (
        <details className="rounded-xl bg-paper px-3 py-2">
          <summary className="cursor-pointer py-1 text-sm text-ink-soft hover:text-ink">
            {fill(text.assistant_brief_more, { n: rows.length - SHOWN })}
          </summary>
          <ul className="divide-y divide-rule">{rows.slice(SHOWN).map(row)}</ul>
        </details>
      )}
      {missing > 0 && <p className="text-xs text-muted">{fill(text.assistant_brief_missing, { n: missing })}</p>}
      <Footnote label={text.assistant_brief_note_label}>
        {brief.as_of && <p>{fill(text.assistant_brief_date, { date: brief.as_of.replaceAll("-", "/") })}</p>}
        <p>{text.assistant_brief_note}</p>
        <p>{text.assistant_brief_sources}</p>
        <p>{disclaimer}</p>
      </Footnote>
    </div>
  );
}

function Tile({
  label,
  none,
  m,
  quotes,
}: {
  label: string;
  none: string;
  m: Mover | null;
  quotes: Record<string, TrackerQuote>;
}) {
  const tone = !m ? "" : m.pct > 0 ? "text-price-up" : m.pct < 0 ? "text-price-down" : "text-price-flat";
  const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "-" : "");
  return (
    <div className="min-w-0 rounded-xl bg-paper p-3">
      <p className="text-xs text-muted">{label}</p>
      {m ? (
        <>
          <p className="mt-1 truncate font-medium text-ink">{quotes[m.code]?.name ?? m.code}</p>
          <p className={`font-display text-xl font-semibold tabular-nums ${tone}`}>
            {sign(m.pct)}
            {formatPercent(Math.abs(m.pct))}
          </p>
          {m.amount !== null && (
            <p className={`text-xs tabular-nums ${tone}`}>
              {sign(m.amount)}
              {formatNumber(Math.abs(Math.round(m.amount)), 0)} 元
            </p>
          )}
        </>
      ) : (
        <p className="mt-1 text-sm text-ink-soft">{none}</p>
      )}
    </div>
  );
}

function Row({ code, s, text }: { code: string; s: StockBrief; text: Record<string, string> }) {
  const ai = s.ai ?? [];
  // the summary already covers the institutional streak and the year range; announcements and
  // ex-dividend dates keep their own line
  const events: BriefEvent[] = ai.length ? s.events.filter((e) => e.kind === "news" || e.kind === "ex") : s.events;
  const name = (
    <>
      <span className="mr-1.5 text-sm tabular-nums text-muted">{code}</span>
      {s.name}
    </>
  );
  return (
    <li className="space-y-1.5 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        {s.href ? (
          <Link href={`${s.href}#tab-news`} className="font-medium text-ink hover:text-brand">
            {name}
          </Link>
        ) : (
          <span className="font-medium text-ink">{name}</span>
        )}
        {ai.length > 0 ? (
          <span className="text-xs text-muted">{text.assistant_brief_ai}</span>
        ) : (
          s.price && <span className="text-xs tabular-nums text-ink-soft">{s.price}</span>
        )}
      </div>
      <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink marker:text-muted">
        {ai.map((line) => (
          <li key={line}>{line}</li>
        ))}
        {events.map((e, i) => (
          <li key={i}>
            {e.text}
            {e.summary?.map((line) => (
              <span key={line} className="block text-[13px] text-ink-soft">
                {line}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </li>
  );
}
