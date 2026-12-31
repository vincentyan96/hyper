import type { Metadata } from "next";

import Footnote from "@/components/Footnote";
import StocksView from "@/components/StocksView";
import { getCopy, getIndex, t, uiStrings } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "watch_title") };

// The same screen serves /stocks/ and /watchlist/; StocksView switches between them in place.
export default function WatchlistPage() {
  const stocks = getIndex();
  return (
    <div className="wide-page space-y-8 sm:space-y-10">
      <StocksView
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
        titles={{ all: t(copy, "stocks_title"), watch: t(copy, "watch_title") }}
        hint={t(copy, "search_hint", { count: stocks.length })}
      />
      <Footnote label={t(copy, "disclaimer_label")}>
        <p>{copy.disclaimer}</p>
      </Footnote>
    </div>
  );
}
