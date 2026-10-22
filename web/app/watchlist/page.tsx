import type { Metadata } from "next";

import StockTable from "@/components/StockTable";
import { getCopy, getIndex, t, uiStrings } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "watch_title") };

export default function WatchlistPage() {
  const stocks = getIndex();
  return (
    <div className="space-y-8">
      <header className="page-hero space-y-1.5">
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">{t(copy, "watch_title")}</h1>
      </header>
      <StockTable
        mode="watch"
        stocks={stocks}
        text={{
          ...uiStrings(copy),
          placeholder: t(copy, "home_search_placeholder"),
          label: t(copy, "search_label"),
          empty: t(copy, "home_search_empty"),
          code: t(copy, "table_code"),
          name: t(copy, "table_name"),
          health: t(copy, "table_health"),
          valuation: t(copy, "table_valuation"),
        }}
        zones={{ low: t(copy, "percentile_low"), mid: t(copy, "percentile_mid"), high: t(copy, "percentile_high") }}
      />
      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </div>
  );
}
