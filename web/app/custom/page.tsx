import type { Metadata } from "next";

import GlassCard from "@/components/GlassCard";
import { getCopy, t } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "custom_title") };

// Placeholder for the 客製化 tab; the spec is still to be confirmed.
export default function CustomPage() {
  return (
    <article className="space-y-6">
      <header className="page-hero">
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">{t(copy, "custom_title")}</h1>
      </header>
      <GlassCard>
        <p className="text-ink-soft">{t(copy, "custom_placeholder")}</p>
      </GlassCard>
    </article>
  );
}
