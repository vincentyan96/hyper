import { fill } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";
import type { Dividends } from "@/lib/types";

/** 2026-07-16 -> 2026/07/16 */
const slash = (d: string) => d.replaceAll("-", "/");

interface Props {
  dividends: Dividends;
  years: number;
  text: Record<string, string>;
  /** the sentences and note are shown in the module's ★ instead */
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

export default function DividendSection({ dividends, years, text, bare = false }: Props) {
  const events = dividends.events ?? [];
  return (
    <div className="space-y-4">
      {!bare && (
        <div className="space-y-1 text-[15px] text-ink-soft">
          {dividendLines(dividends, years, text).map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
      )}
      {events.length > 0 ? (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[20rem] text-sm">
            <thead>
              <tr className="border-b border-rule text-xs text-muted">
                <th scope="col" className="px-1 py-2 text-left font-normal">{text.dividends_ex_date}</th>
                <th scope="col" className="px-1 py-2 text-right font-normal">{text.dividends_cash}</th>
                <th scope="col" className="px-1 py-2 text-right font-normal">{text.dividends_ref}</th>
                <th scope="col" className="px-1 py-2 text-right font-normal">{text.dividends_fill}</th>
                <th scope="col" className="px-1 py-2 text-right font-normal">{text.dividends_pay}</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.ex_date} className="border-b border-rule last:border-b-0">
                  <td className="px-1 py-2 tabular-nums text-ink-soft">
                    {slash(e.ex_date)}
                    {e.upcoming && (
                      <span className="ml-1 rounded bg-gold/20 px-1.5 py-0.5 text-xs text-ink-soft">
                        {text.dividends_upcoming}
                      </span>
                    )}
                  </td>
                  <td className="px-1 py-2 text-right tabular-nums text-ink">
                    {e.cash > 0 ? formatNumber(e.cash) : "—"}
                    {e.stock > 0 && (
                      <span className="block text-xs text-muted">
                        {fill(text.dividends_stock_inline, { stock: formatNumber(e.stock) })}
                      </span>
                    )}
                  </td>
                  <td className="px-1 py-2 text-right tabular-nums text-ink">
                    {e.reference_price !== null ? formatNumber(e.reference_price) : "—"}
                  </td>
                  <td className="px-1 py-2 text-right tabular-nums text-ink-soft">
                    {e.upcoming
                      ? "—"
                      : e.fill_days !== null
                        ? fill(text.dividends_fill_days, { days: e.fill_days })
                        : text.dividends_fill_none}
                  </td>
                  <td className="px-1 py-2 text-right tabular-nums text-muted">
                    {e.pay_date ? slash(e.pay_date) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-ink-soft">{text.dividends_none}</p>
      )}
      {!bare && <p className="text-xs text-muted">{text.dividends_note}</p>}
    </div>
  );
}
