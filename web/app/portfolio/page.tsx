import type { Metadata } from "next";

import GlassCard from "@/components/GlassCard";
import HoldingsImport, { type Security } from "@/components/HoldingsImport";
import HomeAllocation from "@/components/HomeAllocation";
import { referenceAllocation } from "@/lib/allocation/allocation";
import { getAllocationTiers, getCopy, getEtfs, getIndex, getMarket, t, uiStrings } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "portfolio_title") };

export default function PortfolioPage() {
  const securities: Security[] = [
    ...getIndex().map((s) => ({
      code: s.code,
      name: s.name,
      href: `/stock/${s.code}/`,
    })),
    ...getEtfs().map((e) => ({
      code: e.code,
      name: e.name,
      href: `/etf/${e.code}/`,
    })),
  ];
  const pe = getMarket().valuation?.pe;
  const tiers = getAllocationTiers();
  return (
    <article className="space-y-8">
      <header className="page-hero space-y-1.5">
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">
          {t(copy, "portfolio_title")}
        </h1>
        <p className="text-sm text-muted">{t(copy, "portfolio_intro")}</p>
      </header>
      <HoldingsImport securities={securities} text={uiStrings(copy)} />
      <GlassCard aria-labelledby="pf-alloc" className="space-y-4">
        <h2 id="pf-alloc" className="text-base font-semibold text-ink">
          {t(copy, "pf_alloc_title")}
        </h2>
        <HomeAllocation
          allocation={referenceAllocation(pe?.percentile, tiers)}
          tiers={tiers}
          zone={pe?.zone ? t(copy, `zone_full_${pe.zone}`) : null}
          copy={copy}
        />
      </GlassCard>
      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </article>
  );
}
