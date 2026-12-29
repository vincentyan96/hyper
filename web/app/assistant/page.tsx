import type { Metadata } from "next";

import DailyBrief from "@/components/DailyBrief";
import GlassCard from "@/components/GlassCard";
import Info from "@/components/Info";
import { getCopy, getDailyBrief, t } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: t(copy, "assistant_title") };

// AI assistant: the daily holdings brief now; free-form questions come later.
export default function AssistantPage() {
  const brief = getDailyBrief();
  return (
    <div className="space-y-3 sm:space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">{t(copy, "assistant_title")}</h1>

      <GlassCard aria-labelledby="brief" className="space-y-3">
        <div className="section-title flex items-center justify-between gap-3 border-b border-rule pb-2.5">
          <h2 id="brief" className="text-base font-semibold text-ink">
            {t(copy, "assistant_brief_title")}
          </h2>
          <span className="flex items-center gap-2">
            {brief.as_of && (
              <span className="text-xs tabular-nums text-muted">
                {t(copy, "assistant_brief_date", { date: brief.as_of.slice(5).replace("-", "/") })}
              </span>
            )}
            <Info k="assistant_brief" date={brief.as_of} />
          </span>
        </div>
        <DailyBrief
          stocks={brief.stocks}
          text={{
            empty: t(copy, "assistant_brief_empty"),
            empty_link: t(copy, "assistant_brief_empty_link"),
            quiet: t(copy, "assistant_brief_quiet"),
            ai: t(copy, "assistant_brief_ai"),
          }}
        />
      </GlassCard>

      <GlassCard>
        <p className="text-ink-soft">{t(copy, "assistant_coming")}</p>
      </GlassCard>

      <div className="space-y-1 text-xs leading-relaxed text-muted">
        <p>{t(copy, "assistant_brief_sources")}</p>
        <p>{copy.disclaimer}</p>
      </div>
    </div>
  );
}
