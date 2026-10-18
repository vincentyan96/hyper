import type { Metadata } from "next";

import { getCopy } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: copy.about.title };

export default function AboutPage() {
  const { about } = copy;
  return (
    <article className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">{about.title}</h1>
        <p className="text-[15px] text-ink-soft">{about.intro}</p>
      </header>
      <dl className="border-t border-ink">
        {about.sections.map((s) => (
          <div key={s.title} className="grid gap-1 border-b border-rule py-4 sm:grid-cols-[8rem_1fr] sm:gap-6">
            <dt className="font-semibold text-ink">{s.title}</dt>
            <dd className="text-[15px] leading-relaxed text-ink-soft">{s.body}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs leading-relaxed text-muted">{copy.disclaimer}</p>
    </article>
  );
}
