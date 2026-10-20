import { getContent, glossaryEntries } from "@/lib/content";

import GlossaryPopover from "./GlossaryPopover";

/** A glossary term by key; `text` overrides the displayed words. */
export default function Term({ k, text }: { k: string; text?: string }) {
  const c = getContent();
  const entry = glossaryEntries(c).find((e) => e.key === k);
  if (!entry)
    throw new Error(`content/indicators.yaml has no glossary term "${k}"`);
  return (
    <GlossaryPopover
      k={k}
      term={text ?? entry.term}
      what={entry.what}
      linkLabel={c.labels.glossary_link}
    />
  );
}

/** The plain label with the technical term in brackets: 每賣 100 元的毛利（毛利率）. */
export function Label({ k }: { k: string }) {
  const ind = getContent().indicators[k];
  if (!ind) throw new Error(`content/indicators.yaml has no indicator "${k}"`);
  if (!ind.term || ind.glossary === false) return <>{ind.label}</>;
  return (
    <>
      {ind.label}
      <span className="font-normal">
        （<Term k={k} />）
      </span>
    </>
  );
}
