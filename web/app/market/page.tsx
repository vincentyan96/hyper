import type { Metadata } from "next";

import DataDates from "@/components/DataDates";
import Footnote from "@/components/Footnote";
import ModuleList from "@/components/ModuleList";
import Tabs from "@/components/Tabs";
import { MarketHero, marketModules, moduleLabels } from "@/components/market/modules";
import { getCopy, getMarket, t } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "market_title") };

export default function MarketPage() {
  const { summary, analysis } = marketModules();
  return (
    <article className="wide-page space-y-8 sm:space-y-10">
      <header className="page-hero">
        <MarketHero market={getMarket()} />
      </header>
      <Tabs labels={[t(copy, "view_summary"), t(copy, "view_analysis")]} className="space-y-5 sm:space-y-6">
        <ModuleList page="market" items={summary} labels={moduleLabels()} bento />
        <ModuleList page="market-analysis" items={analysis} labels={moduleLabels()} bento />
      </Tabs>
      <DataDates copy={copy} />
      <Footnote label={t(copy, "disclaimer_label")}>
        <p>{copy.disclaimer}</p>
      </Footnote>
    </article>
  );
}
