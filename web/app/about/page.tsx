import type { Metadata } from "next";
import GlassCard from "@/components/GlassCard";

import Footnote from "@/components/Footnote";
import { getCopy } from "@/lib/data";
import type { Copy } from "@/lib/types";

const copy = getCopy();

export const metadata: Metadata = { title: copy.about.title };

type Card = Copy["about"]["cards"][number];

// threshold bands are told apart by their words, not colour: red and green are price colours (spec 2.2, 9.5)
const TONE_BG: Record<string, string> = {
  green: "bg-paper text-ink-soft ring-1 ring-inset ring-rule",
  yellow: "bg-paper text-ink-soft ring-1 ring-inset ring-rule",
  red: "bg-paper text-ink-soft ring-1 ring-inset ring-rule",
  low: "bg-brand/8 text-brand",
  mid: "bg-brand/15 text-brand",
  high: "bg-brand/25 text-brand",
};
const LIGHTS = new Set(["green", "yellow", "red"]);
const TONE_WORD: Record<string, string> = {
  green: (copy.about as unknown as Record<string, string>).tone_green,
  yellow: (copy.about as unknown as Record<string, string>).tone_yellow,
  red: (copy.about as unknown as Record<string, string>).tone_red,
};

// One pictogram per light (24px line icons, currentColor)
const ICONS: Record<Card["key"], React.ReactNode> = {
  growth: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
  quality: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="3" />
      <path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
    </>
  ),
  safety: <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3zM8.5 12l2.5 2.5 4.5-5" />,
  stability: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4M7.5 14.5l1.5 1.5 3-3" />
    </>
  ),
  valuation: (
    <>
      <path d="M4 18a8 8 0 1 1 16 0" />
      <path d="M12 18l4-5" />
    </>
  ),
};

function Icon({ k }: { k: Card["key"] }) {
  return (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {ICONS[k]}
      </svg>
    </span>
  );
}

function Scale({ scale }: { scale: Card["scales"][number] }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted">{scale.name}</p>
      <div className="grid grid-cols-3 gap-1 text-center text-xs font-medium tabular-nums">
        {scale.segments.map((s) => (
          <span key={s.tone} className={`flex items-center justify-center gap-1 rounded-lg py-2 ${TONE_BG[s.tone]}`}>
            {LIGHTS.has(s.tone) && <span>{TONE_WORD[s.tone]}</span>}
            {s.text}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function AboutPage() {
  const { about } = copy;
  return (
    <article className="space-y-3 sm:space-y-4">
      <header className="page-hero space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{about.title}</h1>
        <p className="text-[15px] text-ink-soft">{about.intro}</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        {about.cards.map((c) => (
          <GlassCard key={c.key} aria-labelledby={`about-${c.key}`} className="space-y-4">
            <div className="flex items-start gap-3">
              <Icon k={c.key} />
              <div>
                <h2 id={`about-${c.key}`} className="font-semibold text-ink">
                  {c.title}
                </h2>
                <p className="text-[15px] text-ink-soft">{c.question}</p>
              </div>
            </div>
            <p className="inline-block rounded-lg bg-paper px-3 py-1.5 text-sm text-ink">{c.formula}</p>
            {c.scales.map((s) => (
              <Scale key={s.name} scale={s} />
            ))}
            {c.scales.length > 1 && <p className="text-xs text-muted">{about.scale_note}</p>}
          </GlassCard>
        ))}
      </div>
      <Footnote label={about.rules_label}>
        {about.sections.map((s) => (
          <p key={s.title}>
            <span className="font-medium text-ink-soft">{s.title}：</span>
            {s.body}
          </p>
        ))}
      </Footnote>
      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </article>
  );
}
