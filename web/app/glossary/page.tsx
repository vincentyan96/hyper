import type { Metadata } from "next";
import Link from "next/link";

import GlassCard from "@/components/GlassCard";

import { getContent, glossaryEntries } from "@/lib/content";
import { getIndex, getMarket, getStock } from "@/lib/data";
import { formatPercent } from "@/lib/format";

const content = getContent();
const text = content.glossary_page;

export const metadata: Metadata = { title: text.title };

// Every technical term on the site in plain words (readability spec article 2.2).
export default function GlossaryPage() {
  const entries = glossaryEntries(content);
  const market = getMarket();
  const first = getIndex()[0];
  const days = first ? getStock(first.code).volume_profile?.days : undefined;
  const values: Record<string, string> = {
    low: formatPercent(market.low_below),
    high: formatPercent(market.high_above),
    days: days ? String(days) : "N",
  };
  const fill = (text: string) =>
    text.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);
  return (
    <article className="space-y-3 sm:space-y-4">
      <header className="page-hero space-y-3">
        <h1 className="text-[28px] font-semibold leading-tight text-ink">
          {text.title}
        </h1>
        <p className="text-sm leading-relaxed text-ink-soft">{text.intro}</p>
      </header>
      <nav aria-label={text.title} className="flex flex-wrap gap-2">
        {entries.map((e) => (
          <a
            key={e.key}
            href={`#${e.key}`}
            className="rounded-full border border-rule bg-surface px-3 py-1 text-xs text-ink-soft hover:border-brand hover:text-brand"
          >
            {e.term}
          </a>
        ))}
      </nav>
      <dl className="space-y-3">
        {entries.map((e, i) => (
          <GlassCard
            tile
            index={i}
            key={e.key}
            id={e.key}
            className="scroll-mt-20 space-y-1.5 p-4"
          >
            <dt className="text-base font-semibold text-ink">
              {e.term}
              {e.label && (
                <span className="ml-2 text-sm font-normal text-muted">
                  {e.label}
                </span>
              )}
            </dt>
            <dd className="text-[15px] leading-relaxed text-ink">{e.what}</dd>
            {e.why && (
              <dd className="text-sm leading-relaxed text-ink-soft">{e.why}</dd>
            )}
            {e.calc && (
              <dd>
                <details className="text-xs leading-relaxed text-ink-soft">
                  <summary className="cursor-pointer text-brand">
                    {text.calc_label}
                  </summary>
                  <p className="mt-1">{fill(e.calc)}</p>
                </details>
              </dd>
            )}
          </GlassCard>
        ))}
      </dl>
      <p className="text-xs leading-relaxed text-muted">
        {content.disclaimer}{" "}
        <Link href="/about/" className="underline underline-offset-2">
          {content.color_guide.links.about}
        </Link>
      </p>
    </article>
  );
}
