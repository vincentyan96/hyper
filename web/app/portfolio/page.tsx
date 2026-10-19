import type { Metadata } from "next";

import PortfolioView, { type Holdable } from "@/components/PortfolioView";
import { getCopy, getEtfs, getIndex, getStock, t, uiStrings } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "portfolio_title") };

export default function PortfolioPage() {
  const etfGroup = t(copy, "portfolio_etf_group");
  const stocks: Holdable[] = [
    ...getIndex().map((s) => ({ ...s, kind: "stock" as const })),
    ...getEtfs().map((e) => ({
      code: e.code, name: e.name, industry: etfGroup, index: etfGroup, supported: false,
      close: e.close, dividend_yield: e.trailing_yield, lights: [], valuation: null, kind: "etf" as const,
    })),
  ];
  const firstStock = getIndex()[0];
  const priceDate = firstStock ? getStock(firstStock.code).as_of : "";
  return (
    <article className="space-y-8">
      <header className="page-hero space-y-1.5">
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
