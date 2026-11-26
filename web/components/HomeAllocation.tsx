import AllocationView, { type HoldingsBasis } from "@/components/AllocationView";
import Footnote from "@/components/Footnote";
import { type AllocationConfig, drawdownFromHigh, pickRow } from "@/lib/allocation/allocation";
import { t, uiStrings } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";
import type { Copy } from "@/lib/types";

// "參考持股比例" on the home page and 我的持股: how far the TAIEX is below its one-year high,
// the split for the chosen profile, the row × profile table, and the facts and disclaimer behind ★.

const pct0 = (v: number) => `${Math.round(v * 100)}%`;
const slash = (d: string) => d.replaceAll("-", "/");

export default function HomeAllocation({
  config,
  candles,
  copy,
  basis,
}: {
  config: AllocationConfig;
  candles: { date: string; close: number }[] | null;
  copy: Copy;
  /** home page only: value the 持股追蹤 holdings and pair them with the typed cash */
  basis?: HoldingsBasis;
}) {
  const dd = drawdownFromHigh(candles, config.window_days);
  const row = pickRow(dd?.drawdown, config.rows);
  if (!dd || row === null)
    return (
      <div className="space-y-2">
        <p className="rounded-xl bg-paper p-4 text-sm text-ink-soft">{t(copy, "home_alloc_empty")}</p>
        <Footnote label={t(copy, "calc_note_label")}>
          <p>{t(copy, "home_alloc_disclaimer")}</p>
        </Footnote>
      </div>
    );

  const { rows } = config;
  const ranges = rows.map((r, i) =>
    i < rows.length - 1
      ? t(copy, "home_alloc_range", { from: pct0(r.from), to: pct0(rows[i + 1].from) })
      : t(copy, "home_alloc_range_last", { from: pct0(r.from) }),
  );
  const close = formatNumber(dd.close, 2);
  // change from the one-year high, signed and coloured the Taiwan way (red up, green down)
  const move = -dd.drawdown;
  const high = formatNumber(dd.high, 2);

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-paper p-4">
        <p className="text-[13px] text-muted">{t(copy, "home_alloc_dd_title")}</p>
        <p
          className={`mt-1 font-display text-[26px] font-semibold tabular-nums tracking-tight ${move > 0 ? "text-price-up" : move < 0 ? "text-price-down" : "text-price-flat"}`}
        >
          {move > 0 ? "+" : move < 0 ? "-" : ""}
          {formatPercent(Math.abs(move))}
        </p>
        <p className="mt-0.5 text-xs tabular-nums text-ink-soft">
          {t(copy, "home_alloc_dd_sub", {
            date: slash(dd.date).slice(5),
            close,
            high,
            high_date: slash(dd.high_date),
          })}
        </p>
      </div>

      <AllocationView rows={rows} current={row} rangeLabels={ranges} text={uiStrings(copy)} basis={basis} />

      <Footnote label={t(copy, "calc_note_label")}>
        <p>
          {t(copy, "home_alloc_reason", {
            date: slash(dd.date),
            close,
            days: dd.days,
            high,
            high_date: slash(dd.high_date),
            dd: formatPercent(dd.drawdown),
            range: ranges[row],
          })}
        </p>
        {rows.map((r, i) => (
          <p key={r.from}>{t(copy, `home_alloc_fact_${i}`)}</p>
        ))}
        <p>{t(copy, "home_alloc_disclaimer")}</p>
      </Footnote>
    </div>
  );
}
