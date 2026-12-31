import { ChevronDown } from "lucide-react";

import { fill } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";
import type { DividendEvent, DividendYear, Dividends } from "@/lib/types";

/** 2026-07-16 -> 2026/07/16 */
const slash = (d: string) => d.replaceAll("-", "/");

interface Props {
  dividends: Dividends;
  years: number;
  text: Record<string, string>;
  /** the sentences and note are shown in the module's ⓘ instead */
  bare?: boolean;
}

/** The yield's position and the next ex-date, as sentences. */
export function dividendLines(dividends: Dividends, years: number, text: Record<string, string>): string[] {
  const { yield: y, next } = dividends;
  const lines: string[] = [];
  if (y)
    lines.push(
      fill(text.dividends_yield, {
        yield: formatPercent(y.current),
        years,
        percentile: formatPercent(y.percentile),
        label: y.label,
      }),
    );
  lines.push(
    next
      ? fill(text.dividends_next, {
          date: next.ex_date,
          cash: next.cash ? fill(text.dividends_next_cash, { cash: formatNumber(next.cash) }) : "",
        })
      : text.dividends_next_none,
  );
  return lines;
}

/** One year: its total against the best year, opening to every ex-date in it. */
function Year({ year: y, events, max, text }: { year: DividendYear; events: DividendEvent[]; max: number; text: Record<string, string> }) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="w-14 shrink-0">
          <span className="block text-[15px] font-medium tabular-nums text-ink">{y.year}</span>
          {y.in_progress && <span className="block text-xs text-muted">{text.dividends_so_far}</span>}
        </span>
        <span aria-hidden="true" className="h-2 min-w-0 flex-1 rounded-full bg-paper">
          <span className="grow-x block h-full rounded-full bg-brand" style={{ width: `${(y.cash / max) * 100}%` }} />
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-[15px] font-semibold tabular-nums text-ink">{fill(text.dividends_total, { cash: formatNumber(y.cash) })}</span>
          <span className="block text-xs tabular-nums text-muted">
            {fill(text.dividends_times, { times: y.times })}
            {y.stock > 0 && `・${fill(text.dividends_stock_inline, { stock: formatNumber(y.stock) })}`}
          </span>
        </span>
        <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <dl className="mb-3 space-y-2 rounded-xl bg-paper p-3 text-sm tabular-nums">
        {events.map((e) => (
          <div key={e.ex_date} className="grid grid-cols-2 gap-x-4 gap-y-1 border-b border-rule pb-2 last:border-b-0 last:pb-0 sm:grid-cols-4">
            {(
              [
                [
                  text.dividends_ex_date,
                  <>
                    {slash(e.ex_date)}
                    {e.upcoming && <span className="ml-1 rounded bg-gold/20 px-1.5 py-0.5 text-xs text-ink-soft">{text.dividends_upcoming}</span>}
                  </>,
                ],
                [
                  text.dividends_cash,
                  <>
                    {e.cash > 0 ? formatNumber(e.cash) : "—"}
                    {e.stock > 0 && <span className="ml-1 text-xs text-muted">{fill(text.dividends_stock_inline, { stock: formatNumber(e.stock) })}</span>}
                  </>,
                ],
                [text.dividends_ref, e.reference_price !== null ? formatNumber(e.reference_price) : "—"],
                [
                  text.dividends_fill,
                  e.upcoming ? "—" : e.fill_days !== null ? fill(text.dividends_fill_days, { days: e.fill_days }) : text.dividends_fill_none,
                ],
                [text.dividends_pay, e.pay_date ? slash(e.pay_date) : "—"],
              ] as [string, React.ReactNode][]
            ).map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-ink">{value}</dd>
              </div>
            ))}
          </div>
        ))}
      </dl>
    </details>
  );
}

export default function DividendSection({ dividends, years, text, bare = false }: Props) {
  const events = dividends.events ?? [];
  const paid = dividends.history;
  const max = Math.max(...paid.map((y) => y.cash), 1e-9);
  return (
    <div className="space-y-4">
      {!bare && (
        <div className="space-y-1 text-[15px] text-ink-soft">
          {dividendLines(dividends, years, text).map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
      )}
      {paid.length > 0 ? (
        <ul className="divide-y divide-rule">
          {paid.map((y) => (
            <li key={y.year}>
              <Year year={y} events={events.filter((e) => e.ex_date.startsWith(String(y.year)))} max={max} text={text} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-soft">{text.dividends_none}</p>
      )}
      {!bare && <p className="text-xs text-muted">{text.dividends_note}</p>}
    </div>
  );
}
