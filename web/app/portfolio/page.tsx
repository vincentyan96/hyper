import type { Metadata } from "next";

import PortfolioView from "@/components/PortfolioView";
import { getCopy, getIndex, getStock, t, uiStrings } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "portfolio_title") };

export default function PortfolioPage() {
  const stocks = getIndex();
  const priceDate = stocks.length ? getStock(stocks[0].code).as_of : "";
  return (
    <article className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">{t(copy, "portfolio_title")}</h1>
        <p className="text-sm text-muted">{t(copy, "portfolio_intro")}</p>
      </header>
      <PortfolioView
        stocks={stocks}
        lightLabels={copy.lights}
        zoneLabels={{ low: t(copy, "percentile_low"), mid: t(copy, "percentile_mid"), high: t(copy, "percentile_high") }}
        priceDate={priceDate}
        text={uiStrings(copy)}
      />
      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </article>
  );
}
