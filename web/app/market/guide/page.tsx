import type { Metadata } from "next";
import Link from "next/link";
import GlassCard from "@/components/GlassCard";

import { getCopy, t } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "guide_title") };

interface GuideItem {
  name: string;
  data: string;
  method: string;
}

export default function GuidePage() {
  const guide = (
    copy as unknown as { guide: { intro: string; items: GuideItem[] } }
  ).guide;
  return (
    <article className="space-y-3 sm:space-y-4">
      <header className="page-hero space-y-3">
        <nav aria-label="breadcrumb" className="text-sm text-muted">
          <Link href="/market/" className="hover:text-ink">
            {t(copy, "market_title")}
          </Link>
          <span aria-hidden="true" className="mx-2">
            /
          </span>
          <span className="text-ink-soft">{t(copy, "guide_title")}</span>
        </nav>
        <h1 className="text-[28px] font-semibold leading-tight text-ink">
          {t(copy, "guide_title")}
        </h1>
        <p className="text-[15px] leading-relaxed text-ink-soft">
          {guide.intro}
        </p>
      </header>
      {guide.items.map((it, i) => (
        <GlassCard key={it.name} aria-labelledby={`g${i}`} className="space-y-3">
          <h2 id={`g${i}`} className="text-base font-semibold text-ink">
            {it.name}
          </h2>
          <dl className="space-y-2 text-sm leading-relaxed">
            <div>
              <dt className="text-xs text-muted">{t(copy, "guide_data")}</dt>
              <dd className="text-ink-soft">{it.data}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{t(copy, "guide_method")}</dt>
              <dd className="text-ink-soft">{it.method}</dd>
            </div>
          </dl>
        </GlassCard>
      ))}
      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </article>
  );
}
