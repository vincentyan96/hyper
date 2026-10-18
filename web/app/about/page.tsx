import type { Metadata } from "next";

import { getCopy } from "@/lib/data";

const copy = getCopy();

export const metadata: Metadata = { title: copy.about.title };

export default function AboutPage() {
  const { about } = copy;
  return (
    <article className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-gray-900">{about.title}</h1>
        <p className="leading-relaxed text-gray-700">{about.intro}</p>
      </header>
      {about.sections.map((s) => (
        <section key={s.title} className="space-y-2 rounded-2xl border border-gray-200 bg-white p-4">
          <h2 className="text-lg font-bold text-gray-900">{s.title}</h2>
          <p className="leading-relaxed text-gray-700">{s.body}</p>
        </section>
      ))}
      <p className="rounded-xl bg-gray-100 p-3 text-sm leading-relaxed text-gray-700">{copy.disclaimer}</p>
    </article>
  );
}
