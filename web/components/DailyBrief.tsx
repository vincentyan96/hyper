"use client";

import { CalendarDays, ChevronDown, Megaphone } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import Footnote from "@/components/Footnote";
import type { TrackerQuote } from "@/components/HoldingsTracker";
import VersusChart from "@/components/VersusChart";
import { formatNumber, formatOneDecimal, formatPercent } from "@/lib/format";
import { contributions, dividendsAhead, type ExDate, versusMarket } from "@/lib/portfolio/brief";
import { useAllHoldings } from "@/lib/portfolio/useHoldings";
import type { BriefEvent, DailyBrief as Brief, StockBrief } from "@/lib/types";

const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? `{${k}}`));
/** holdings listed at once; the rest are folded */
const SHOWN = 6;
const WHO = ["foreign", "trust", "dealer"] as const;

type Text = Record<string, string>;
const tone = (v: number | null | undefined) => (!v ? "text-price-flat" : v > 0 ? "text-price-up" : "text-price-down");
const arrow = (v: number) => (v > 0 ? "▲" : v < 0 ? "▼" : "");
/** today in Taiwan, YYYY-MM-DD */
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" }).format(new Date());

// AI 助理 (home, AI1), pictures first: the holdings against the index, which ones made the day's
// result, ex-dividend dates ahead, and one line of small charts per holding. The words, including the
// AI summary, are inside each line. The data file holds every stock and is the same for all readers;
// this browser picks out its own holdings, which are never uploaded.
export default function DailyBrief({
  quotes,
  ex,
  text,
  disclaimer,
}: {
  quotes: Record<string, TrackerQuote>;
  /** next announced ex-dividend date per code */
  ex: Record<string, ExDate | null>;
  /** copy keys assistant_brief_*, without the prefix */
  text: Text;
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
        {text.empty}
        <span className="mt-1 block text-brand">{text.empty_link}</span>
      </Link>
    );
  if (failed) return <p className="rounded-xl bg-paper p-4 text-sm text-ink-soft">{text.failed}</p>;
  if (!brief) return <div className="h-64 skeleton rounded-xl" aria-hidden="true" />;

  // files written before the charts have no days
  const days = brief.days ?? [];
  const closes = Object.fromEntries(holdings.map((h) => [h.code, brief.stocks[h.code]?.chart?.closes]));
  const versus = versusMarket(holdings, closes, brief.index ?? []);
  const parts = contributions(holdings, quotes);
  const dividends = dividendsAhead(holdings, ex, today());
  // stocks with something of their own today first, in the order of the list otherwise
  const own = (c: string) => brief.stocks[c].events.some((e) => e.kind === "news" || e.kind === "ex");
  const codes = holdings.map((h) => h.code).filter((c) => brief.stocks[c]);
  const rows = [...codes].sort((a, b) => Number(own(b)) - Number(own(a)));
  const missing = holdings.length - rows.length;
  const name = (code: string) => quotes[code]?.name ?? brief.stocks[code]?.name ?? code;
  const md = (d: string) => d.slice(5).replace("-", "/");
  const row = (code: string) => <Row key={code} s={brief.stocks[code]} pct={quotes[code]?.change_pct ?? null} text={text} />;

  return (
    <div className="space-y-7">
      {versus && (
        <Section title={text.vs} aside={brief.as_of ? fill(text.today, { date: md(brief.as_of) }) : undefined}>
          <div className="grid grid-cols-2 gap-2">
            <Big label={text.mine} v={versus.mineDay} strong />
            <Big label={text.market} v={versus.marketDay} />
          </div>
          <Gap mine={versus.mineDay} market={versus.marketDay} text={text} />
          <VersusChart
            days={days}
            mine={versus.mine}
            market={versus.market}
            labels={{ mine: text.mine, market: text.market, range: fill(text.days, { n: days.length - 1 }), until: text.until }}
          />
        </Section>
      )}

      {parts.rows.length > 0 && (
        <Section title={parts.unit === "amount" ? text.contrib : text.contrib_pct}>
          {parts.rows.every((p) => p.value === 0) ? (
            <p className="text-sm text-ink-soft">{text.flat}</p>
          ) : (
            <Bars
              rows={parts.rows.map((p) => ({
                key: p.code ?? "rest",
                label: p.code ? name(p.code) : fill(text.contrib_rest, { n: p.count }),
                value: p.value,
                text: parts.unit === "amount" ? formatNumber(Math.abs(Math.round(p.value)), 0) : formatPercent(Math.abs(p.value)),
              }))}
            />
          )}
        </Section>
      )}

      {dividends.length > 0 && (
        <Section title={text.dividend}>
          <ul className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
            {dividends.map((d) => (
              <li key={d.code} className="min-w-32 shrink-0 snap-start rounded-xl bg-paper p-3">
                <p className="text-[17px] font-semibold tabular-nums text-ink">{md(d.date)}</p>
                <p className="truncate text-sm text-ink-soft">{name(d.code)}</p>
                <p className="mt-1 text-sm font-medium tabular-nums text-ink">
                  {d.amount !== null
                    ? fill(text.dividend_amount, { amount: formatNumber(Math.round(d.amount), 0) })
                    : d.cash !== null
                      ? fill(text.dividend_share, { cash: Math.round(d.cash * 10000) / 10000 })
                      : text.dividend_stock}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={text.scan} aside={text.scan_hint}>
        <div aria-hidden="true" className={`${GRID} whitespace-nowrap text-[11px] text-muted`}>
          <span />
          <span>{fill(text.col_trend, { n: Math.max(1, days.length - 1) })}</span>
          <span>{text.col_year}</span>
          <span className="text-center">{text.col_chips}</span>
          <span />
        </div>
        <ul className="divide-y divide-rule border-y border-rule">{rows.slice(0, SHOWN).map(row)}</ul>
        {rows.length > SHOWN && (
          <details className="group/more">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 text-sm text-brand [&::-webkit-details-marker]:hidden">
              {fill(text.more, { n: rows.length - SHOWN })}
              <ChevronDown size={16} aria-hidden="true" className="transition-transform group-open/more:rotate-180" />
            </summary>
            <ul className="divide-y divide-rule border-y border-rule">{rows.slice(SHOWN).map(row)}</ul>
          </details>
        )}
        {missing > 0 && <p className="text-xs text-muted">{fill(text.missing, { n: missing })}</p>}
      </Section>

      <Footnote label={text.note_label}>
        {brief.as_of && <p>{fill(text.date, { date: brief.as_of.replaceAll("-", "/") })}</p>}
        <p>{text.note_vs}</p>
        <p>{text.note_scan}</p>
        <p>{text.note}</p>
        <p>{text.sources}</p>
        <p>{disclaimer}</p>
      </Footnote>
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[17px] font-semibold text-ink">{title}</h3>
        {aside && <span className="shrink-0 text-xs tabular-nums text-muted">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Big({ label, v, strong = false }: { label: string; v: number; strong?: boolean }) {
  return (
    <div className={`min-w-0 rounded-2xl p-3.5 ${strong ? "bg-brand/[0.09]" : "bg-paper"}`}>
      <p className="text-[13px] text-ink-soft">{label}</p>
      <p className={`mt-0.5 font-display text-[28px] font-bold leading-tight tracking-tight tabular-nums ${tone(v)}`}>
        <span className="mr-0.5 text-[15px]" aria-hidden="true">{arrow(v)}</span>
        <span className="sr-only">{v > 0 ? "+" : v < 0 ? "−" : ""}</span>
        {formatPercent(Math.abs(v))}
      </p>
    </div>
  );
}

function Gap({ mine, market, text }: { mine: number; market: number; text: Text }) {
  // between the two numbers as shown, so the reader's own subtraction gives the same answer
  const shown = (x: number) => Math.round(x * 1000) / 10;
  const v = shown(mine) - shown(market);
  const n = formatOneDecimal(Math.abs(v));
  return <p className="text-[15px] font-medium text-ink">{n === "0.0" ? text.same : fill(v > 0 ? text.more_than : text.less_than, { n })}</p>;
}

/** Gains to the right of a line and losses to its left, on one scale. When every row goes the same way
 *  the line moves to that side and the bars get the whole width. */
function Bars({ rows }: { rows: { key: string; label: string; value: number; text: string }[] }) {
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1e-9);
  const up = rows.some((r) => r.value > 0);
  const down = rows.some((r) => r.value < 0);
  const line = up && down ? 50 : down ? 100 : 0;
  const room = up && down ? 50 : 100;
  return (
    <ul className="space-y-2">
      {rows.map((r, i) => (
        <li key={r.key} className="grid grid-cols-[5rem_1fr_5.25rem] items-center gap-2 text-[15px]">
          <span className="truncate text-ink">{r.label}</span>
          <span aria-hidden="true" className="relative h-5">
            <span className="absolute inset-y-0 w-px bg-bar" style={{ left: `${line}%` }} />
            <span
              className={`absolute inset-y-0.5 ${r.value >= 0 ? "grow-x rounded-r-[4px] bg-price-up" : "grow-x-left rounded-l-[4px] bg-price-down"}`}
              style={{ [r.value >= 0 ? "left" : "right"]: `${r.value >= 0 ? line : 100 - line}%`, width: `${(Math.abs(r.value) / max) * room}%`, "--i": i } as React.CSSProperties}
            />
          </span>
          <span className={`text-right font-semibold tabular-nums ${tone(r.value)}`}>
            <span className="sr-only">{r.value > 0 ? "+" : r.value < 0 ? "−" : ""}</span>
            <span aria-hidden="true" className="mr-0.5 text-[10px]">{arrow(r.value)}</span>
            {r.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

const GRID = "grid grid-cols-[minmax(4.1rem,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_3.1rem_0.875rem] items-center gap-x-2 min-[360px]:gap-x-3";

function Row({ s, pct, text }: { s: StockBrief; pct: number | null; text: Text }) {
  const c = s.chart;
  const ai = s.ai ?? [];
  // the summary already covers the institutional streak and the year range; announcements and
  // ex-dividend dates keep their own line
  const events: BriefEvent[] = ai.length ? s.events.filter((e) => e.kind === "news" || e.kind === "ex") : s.events;
  const has = (k: BriefEvent["kind"]) => s.events.some((e) => e.kind === k);
  return (
    <li>
      <details className="group">
        <summary className={`${GRID} min-h-16 cursor-pointer list-none py-2 [&::-webkit-details-marker]:hidden`}>
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-medium text-ink">{s.name}</span>
            <span className="flex items-center gap-1.5">
              {pct !== null && (
                <span className={`text-[13px] font-semibold tabular-nums ${tone(pct)}`}>
                  <span className="sr-only">{pct > 0 ? "+" : pct < 0 ? "−" : ""}</span>
                  <span aria-hidden="true" className="mr-0.5 text-[10px]">{arrow(pct)}</span>
                  {formatPercent(Math.abs(pct))}
                </span>
              )}
              {has("news") && <Megaphone size={13} role="img" aria-label={text.has_news} className="shrink-0 text-brand" />}
              {has("ex") && <CalendarDays size={13} role="img" aria-label={text.has_ex} className="shrink-0 text-brand" />}
            </span>
          </span>
          <Spark closes={c?.closes} />
          <YearSpot at={c?.year ?? null} low={text.low} high={text.high} />
          <Chips net={c?.chips ?? null} text={text} />
          <ChevronDown size={16} aria-hidden="true" className="text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-3 pb-4 text-sm leading-relaxed">
          {ai.length > 0 && (
            <div className="rounded-xl bg-paper p-3.5">
              <p className="mb-1 text-xs text-muted">{text.ai}</p>
              <ul className="space-y-1 text-ink">{ai.map((line) => <li key={line}>{line}</li>)}</ul>
            </div>
          )}
          {events.length > 0 && (
            <ul className="space-y-1.5 text-ink">
              {events.map((e, i) => (
                <li key={i}>
                  {e.text}
                  {e.summary?.map((line) => <span key={line} className="block text-[13px] text-ink-soft">{line}</span>)}
                </li>
              ))}
            </ul>
          )}
          {c?.chips && (
            <div>
              <p className="mb-1.5 text-xs text-muted">{text.lots}</p>
              <dl className="grid grid-cols-3 gap-2">
                {WHO.map((k) => {
                  const v = c.chips?.[k] ?? 0;
                  return (
                    <div key={k} className="rounded-xl bg-paper px-3 py-2">
                      <dt className="text-xs text-ink-soft">{text[`${k}_full`]}</dt>
                      <dd className={`text-[15px] font-semibold tabular-nums ${tone(v)}`}>
                        {v > 0 ? "+" : v < 0 ? "−" : ""}
                        {formatNumber(Math.abs(v), 0)}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          )}
          {typeof c?.year === "number" && <p className="sr-only">{fill(text.year_text, { p: `${Math.round(c.year * 100)}%` })}</p>}
          {!ai.length && !events.length && !c?.chips && <p className="text-ink-soft">{text.nothing}</p>}
          {s.href && (
            <Link href={`${s.href}#tab-news`} className="inline-flex min-h-11 items-center text-brand hover:underline">
              {text.open}
            </Link>
          )}
        </div>
      </details>
    </li>
  );
}

/** The last month's closes, on a scale of its own; the shape only, so no numbers. */
function Spark({ closes }: { closes?: (number | null)[] }) {
  const v = (closes ?? []).filter((x): x is number => x !== null);
  if (v.length < 2) return <Dash />;
  const lo = Math.min(...v);
  const span = Math.max(...v) - lo || 1;
  const pts = v.map((p, i) => [2 + (i / (v.length - 1)) * 56, 3 + (1 - (p - lo) / span) * 22]);
  const end = pts[pts.length - 1];
  return (
    <svg viewBox="0 0 62 28" className="h-7 w-full" aria-hidden="true">
      <polyline points={pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")} fill="none" stroke="var(--color-muted)" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={end[0]} cy={end[1]} r="2.5" fill="var(--color-brand)" />
    </svg>
  );
}

/** Where the close stands between the one-year low and high. */
function YearSpot({ at, low, high }: { at: number | null; low: string; high: string }) {
  if (at === null) return <Dash />;
  return (
    <span aria-hidden="true" className="block">
      <span className="relative mx-1 block h-1.5 rounded-full bg-bar">
        <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-brand" style={{ left: `${Math.min(1, Math.max(0, at)) * 100}%` }} />
      </span>
      <span className="mt-1.5 flex justify-between text-[10px] leading-none text-muted">
        <span>{low}</span>
        <span>{high}</span>
      </span>
    </span>
  );
}

/** Five days' net buying above the line, net selling below it, for the three institutions. */
function Chips({ net, text }: { net: NonNullable<StockBrief["chart"]>["chips"]; text: Text }) {
  if (!net) return <Dash />;
  const max = Math.max(...WHO.map((k) => Math.abs(net[k] ?? 0)), 1);
  return (
    <span aria-hidden="true" className="grid grid-cols-3 gap-1">
      {WHO.map((k) => {
        const v = net[k] ?? 0;
        const h = v ? Math.max(2, (Math.abs(v) / max) * 13) : 0;
        return (
          <span key={k} className="flex flex-col items-center">
            <span className="relative block h-[27px] w-full">
              <span className="absolute inset-x-0 top-[13px] h-px bg-bar" />
              <span className={`absolute inset-x-[2px] ${v > 0 ? "rounded-t-[2px] bg-price-up" : "rounded-b-[2px] bg-price-down"}`} style={v > 0 ? { bottom: 14, height: h } : { top: 14, height: h }} />
            </span>
            <span className="mt-0.5 text-[10px] leading-none text-muted">{text[k]}</span>
          </span>
        );
      })}
    </span>
  );
}

const Dash = () => <span aria-hidden="true" className="block text-center text-muted">—</span>;
