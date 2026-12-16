import KChart from "@/components/KChart";
import { signTone } from "@/components/MarketDigest";
import { formatNumber, formatPercent } from "@/lib/format";
import { t, uiStrings } from "@/lib/data";
import type { Copy, MarketDoc } from "@/lib/types";

// indicators on the index chart, in the order of the title ★ note
export const INDEX_HELP = ["ma", "vol", "macd", "dmi", "rsi", "bias", "obv", "foreign"] as const;

/** K-line labels for the TAIEX and TPEx charts (index wording for volume, bias, OBV, foreign). */
export function indexKlineText(copy: Copy) {
  const text = {
    ...uiStrings(copy),
    kline_ind_vol: t(copy, "index_kline_vol"),
    kline_desc_vol: t(copy, "index_kline_vol_desc"),
    kline_ind_bias: t(copy, "index_kline_bias"),
    kline_ind_obv: t(copy, "index_kline_obv"),
    kline_ind_foreign: t(copy, "index_kline_foreign"),
    kline_desc_foreign: t(copy, "index_kline_foreign_desc"),
    kline_note: `${t(copy, "index_kline_note")}${t(copy, "index_kline_holding_note")}`,
    ...Object.fromEntries(INDEX_HELP.map((id) => [`kline_help_${id}`, t(copy, `index_help_${id}`)])),
  };
  const tpex = {
    ...text,
    kline_desc_vol: t(copy, "tpex_kline_vol_desc"),
    kline_desc_foreign: t(copy, "tpex_kline_foreign_desc"),
    kline_note: `${t(copy, "tpex_kline_note")}${t(copy, "index_kline_holding_note")}`,
  };
  return { taiex: text, tpex };
}

function Head({ name, close, change, pct, asOf, copy }: {
  name: string; close: number; change: number | null; pct: number | null; asOf: string; copy: Copy;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div>
        <h3 className="text-sm font-semibold text-ink">{name}</h3>
        <p className="font-display text-[28px] font-semibold leading-none tracking-tight tabular-nums text-ink">
          {formatNumber(close)}
        </p>
      </div>
      <div className="space-y-0.5 text-right">
        {change !== null && pct !== null && (
          <p className={`flex items-center justify-end gap-1 text-base font-semibold tabular-nums ${signTone(change)}`}>
            <span aria-hidden="true">{change > 0 ? "▲" : change < 0 ? "▼" : "—"}</span>
            {formatNumber(Math.abs(change))}（{formatPercent(Math.abs(pct))}）
          </p>
        )}
        <p className="text-xs text-muted">{t(copy, "index_as_of", { date: asOf })}</p>
      </div>
    </div>
  );
}

// 大盤漲跌 in 看分析 (Vincent 2026-12-15, M2): the TAIEX and TPEx K-line charts with the analysis
// tools, from the same kline/TAIEX.json and kline/TPEx.json as the index page; nothing new fetched.
export default function IndexKlines({ market, copy }: { market: MarketDoc; copy: Copy }) {
  const text = indexKlineText(copy);
  const idx = market.index;
  const tp = market.tpex;
  return (
    <div className="space-y-6">
      {idx && (
        <div className="space-y-3">
          <Head name={t(copy, "digest_taiex")} close={idx.close} change={idx.change} pct={idx.change_pct} asOf={idx.as_of} copy={copy} />
          <KChart code="TAIEX" text={text.taiex} foreignDays={0} variant="index" />
        </div>
      )}
      {tp && (
        <div className="space-y-3 border-t border-rule pt-5">
          <Head name={t(copy, "digest_tpex")} close={tp.close} change={tp.change} pct={tp.change_pct} asOf={tp.as_of} copy={copy} />
          <KChart code="TPEx" text={text.tpex} foreignDays={0} variant="index" />
        </div>
      )}
    </div>
  );
}
