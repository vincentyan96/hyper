"use client";

import { ChevronRight } from "lucide-react";
import { createContext, useContext, useState } from "react";

import GlassCard from "@/components/GlassCard";
import Sheet from "@/components/Sheet";

export const FinishContext = createContext<() => void>(() => {});
/** Closes the sheet and lets the figures on the card pop up, after the reader has changed them. */
export const useFinish = () => useContext(FinishContext);

// A module as Apple's own apps show one: the whole card is a single button with the gist on it
// (figures, a small picture, one sentence), and opening it brings the full content up as a sheet.
// There is one thing to tap and one result; the notes (★) and the choice of figures live in the sheet.
// With `defaultOpen` the content simply sits on the page and there is nothing to open.
export default function ModuleCard({
  id,
  title,
  summary,
  preview,
  figures,
  editor,
  info,
  aside,
  addon,
  text,
  defaultOpen = false,
  children,
}: {
  id: string;
  title: React.ReactNode;
  /** one sentence, shown when there is no `preview` and no `figures` */
  summary: string;
  /** the module's picture; nothing in it can be tapped on its own */
  preview?: React.ReactNode;
  /** the key numbers of the module */
  figures?: React.ReactNode;
  /** picks which numbers `figures` shows; reached from inside the sheet */
  editor?: React.ReactNode;
  info?: React.ReactNode;
  aside?: React.ReactNode;
  /** a small control beside the title (e.g. a legend popover) */
  addon?: React.ReactNode;
  text: { open: string; close: string; edit: string };
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  // counts the times the figures were changed, so each one replays their entrance
  const [changed, setChanged] = useState(0);
  const notes = (addon || info) && (
    <span className="flex shrink-0 items-center gap-1.5">
      {addon}
      {info}
    </span>
  );
  const period = aside && <span className="truncate text-xs tabular-nums text-muted">{aside}</span>;

  if (defaultOpen)
    return (
      <GlassCard aria-labelledby={id}>
        <div className="section-title flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-baseline gap-2">
            <h2 id={id} className="scroll-mt-28 text-base font-semibold text-ink">
              {title}
            </h2>
            {period}
          </span>
          {notes}
        </div>
        <div className="space-y-4 pt-3">{children}</div>
      </GlassCard>
    );

  return (
    <Sheet
      id={id}
      title={title}
      aside={period}
      notes={notes}
      editor={editor}
      text={text}
      trigger={(open) => (
        <GlassCard aria-labelledby={id} className="module-card relative">
          <div className="section-title flex items-baseline gap-2">
            <h2 id={id} className="min-w-0 scroll-mt-28 text-base font-semibold text-ink">
              {/* stretched over the card: one target, wherever it is tapped */}
              <button type="button" aria-haspopup="dialog" onClick={open} className="module-open text-left after:absolute after:inset-0 after:rounded-[28px]">
                {title}
              </button>
            </h2>
            {period}
          </div>
          {preview && <div className="pt-3">{preview}</div>}
          {figures && (
            <div key={changed} data-changed={changed || undefined} className="pt-3">
              {figures}
            </div>
          )}
          {!preview && !figures && <p className="line-clamp-2 pt-1.5 text-[15px] leading-relaxed text-ink-soft">{summary}</p>}
          <p aria-hidden="true" className="flex items-center gap-0.5 pt-3 text-[15px] text-brand">
            {text.open}
            <ChevronRight size={16} strokeWidth={2.25} />
          </p>
        </GlassCard>
      )}
      wrap={(content, close) => (
        <FinishContext.Provider
          value={() => {
            setChanged((n) => n + 1);
            close();
          }}
        >
          {content}
        </FinishContext.Provider>
      )}
    >
      {children}
    </Sheet>
  );
}
