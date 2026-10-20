import type { Metadata } from "next";

import HoldingsImport, { type Security } from "@/components/HoldingsImport";
import { getCopy, getEtfs, getIndex, t, uiStrings } from "@/lib/data";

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
  return (
    <article className="space-y-8">
      <header className="page-hero space-y-1.5">
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">
          {t(copy, "portfolio_title")}
        </h1>
        <p className="text-sm text-muted">{t(copy, "portfolio_intro")}</p>
      </header>
      <HoldingsImport securities={securities} text={uiStrings(copy)} />
      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </article>
  );
}
