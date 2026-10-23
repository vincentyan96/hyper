import type { Metadata } from "next";

import GlassCard from "@/components/GlassCard";
import { getCopy, t } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "assistant_title") };

// Placeholder until the assistant is built.
export default function AssistantPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-[28px] font-semibold tracking-tight text-ink">{t(copy, "assistant_title")}</h1>
      <GlassCard>
        <p className="text-ink-soft">{t(copy, "assistant_coming")}</p>
      </GlassCard>
    </div>
  );
}
