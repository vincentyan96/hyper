import type { Metadata } from "next";

import GlassCard from "@/components/GlassCard";
import { getCopy, t } from "@/lib/data";

const copy = getCopy();
const SECTIONS = ["what", "why", "where", "photo", "delete", "contact"] as const;

export const metadata: Metadata = { title: t(copy, "privacy_title") };

// What is kept about a signed-in reader and why (spec B6); linked from the sign-in screen.
export default function PrivacyPage() {
  return (
    <article className="space-y-3 sm:space-y-4">
      <header className="page-hero">
        <h1 className="text-[28px] font-semibold leading-tight text-ink">{t(copy, "privacy_title")}</h1>
      </header>
      <GlassCard className="space-y-5">
        {SECTIONS.filter((s) => copy.ui[`privacy_${s}`]).map((s) => (
          <section key={s} className="space-y-1">
            <h2 className="text-base font-semibold text-ink">{t(copy, `privacy_${s}_title`)}</h2>
            <p className="text-[15px] leading-relaxed text-ink-soft">{t(copy, `privacy_${s}`)}</p>
          </section>
        ))}
      </GlassCard>
    </article>
  );
}
