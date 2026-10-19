import { fill } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";
import type { Dividends } from "@/lib/types";

interface Props {
  dividends: Dividends;
  years: number;
  text: Record<string, string>;
}

export default function DividendSection({ dividends, years, text }: Props) {
  const { history, yield: y, next } = dividends;
  return (
    <div className="space-y-4">
      <div className="space-y-1 text-[15px] text-ink-soft">
        {y && (
          <p>
            {fill(text.dividends_yield, {
              yield: formatPercent(y.current),
              years,
              percentile: formatPercent(y.percentile),
              label: y.label,
            })}
          </p>
        )}
        <p>
          {next
            ? fill(text.dividends_next, {
                date: next.ex_date,
                cash: next.cash
                  ? fill(text.dividends_next_cash, {
                      cash: formatNumber(next.cash),
                    })
                  : "",
              })
            : text.dividends_next_none}
        </p>
      </div>
      {history.length > 0 ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-rule text-xs text-muted">
              <th scope="col" className="py-2 text-left font-normal">
                {text.dividends_year}
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                {text.dividends_cash}
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                {text.dividends_stock}
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                {text.dividends_times}
              </th>
            </tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.year} className="border-b border-rule last:border-b-0">
                <td className="py-2 tabular-nums text-ink-soft">
                  {h.year}
                  {h.in_progress && (
                    <span className="ml-1 rounded bg-gold/20 px-1.5 py-0.5 text-[11px] text-ink-soft">
                      {text.dividends_in_progress}
                    </span>
                  )}
                </td>
                <td className="py-2 text-right tabular-nums text-ink">
                  {h.cash > 0 ? formatNumber(h.cash) : "—"}
                </td>
                <td className="py-2 text-right tabular-nums text-ink">
                  {h.stock > 0 ? formatNumber(h.stock) : "—"}
                </td>
                <td className="py-2 text-right tabular-nums text-muted">
                  {h.times}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-ink-soft">{text.dividends_none}</p>
      )}
      <p className="text-xs text-muted">{text.dividends_note}</p>
    </div>
  );
}
