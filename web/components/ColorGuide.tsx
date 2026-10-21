"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import MoodIcon from "@/components/MoodIcon";
import StatusBadge from "@/components/StatusBadge";
import { SIGNAL_FILL, SIGNALS } from "@/lib/cycle";

export interface ColorGuideText {
  title: string;
  open: string;
  close: string;
  items: { key: string; title: string; text: string }[];
  note: string;
  links: Record<string, string>;
  status: { low: string; mid: string; high: string };
  mood: Record<"green" | "yellow" | "red", { word: string }>;
  price: { up: string; down: string; flat: string };
}

const SEEN_KEY = "hyper:color-guide-seen";

function Swatches({ k, text }: { k: string; text: ColorGuideText }) {
  const chip =
    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold";
  if (k === "price")
    return (
      <span className="flex flex-wrap gap-2">
        <span className={`${chip} bg-price-up/10 text-price-up`}>
          ▲ {text.price.up}
        </span>
        <span className={`${chip} bg-price-down/10 text-price-down`}>
          ▼ {text.price.down}
        </span>
        <span className={`${chip} bg-price-flat/10 text-price-flat`}>
          — {text.price.flat}
        </span>
      </span>
    );
  if (k === "status")
    return (
      <span className="flex flex-wrap gap-2">
        {(["low", "mid", "high"] as const).map((l) => (
          <StatusBadge key={l} level={l} text={text.status[l]} />
        ))}
      </span>
    );
  if (k === "mood")
    return (
      <span className="flex flex-wrap gap-3 text-sm text-ink">
        {(["green", "yellow", "red"] as const).map((m) => (
          <span key={m}>
            <MoodIcon level={m} />{" "}
            {text.mood[m].word}
          </span>
        ))}
      </span>
    );
  if (k === "official")
    return (
      <span className="flex flex-wrap gap-2 text-xs text-ink">
        {SIGNALS.map((s) => (
          <span key={s} className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-block size-3 rounded-full"
              style={{ background: SIGNAL_FILL[s] }}
            />
            {s}燈
          </span>
        ))}
      </span>
    );
  return null;
}

// Site-wide "how to read the colours" bottom sheet (readability spec article 3). Opens from the
// header ⓘ at any time, and by itself once on the first visit to the market page (after the splash).
export default function ColorGuide({
  text,
  buttonClass,
}: {
  text: ColorGuideText;
  buttonClass: string;
}) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!path.startsWith("/market")) return;
    let seen = true;
    try {
      seen = localStorage.getItem(SEEN_KEY) === "1";
    } catch {
      // storage blocked: do not pop up on every visit
    }
    if (seen) return;
    // wait for the opening animation to finish
    const timer = window.setInterval(() => {
      if (document.getElementById("splash")) return;
      window.clearInterval(timer);
      setOpen(true);
    }, 300);
    return () => window.clearInterval(timer);
  }, [path]);

  useEffect(() => {
    if (!open) return;
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // the sheet still works for this visit
    }
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-label={text.open}
        title={text.open}
        onClick={() => setOpen(true)}
        className={buttonClass}
      >
        <span
          aria-hidden="true"
          className="flex size-[20px] items-center justify-center rounded-full border-[1.5px] border-current text-[12px] font-semibold leading-none"
        >
          i
        </span>
      </button>
      {open &&
        // portal: the header's backdrop blur would otherwise contain this fixed sheet
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
            role="presentation"
          >
            <button
              type="button"
              aria-label={text.close}
              tabIndex={-1}
              className="absolute inset-0 bg-black/40"
              onClick={() => setOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="color-guide-title"
              className="relative max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-ink shadow-2xl sm:rounded-3xl"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 id="color-guide-title" className="text-lg font-semibold">
                  {text.title}
                </h2>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-full border border-rule px-3 py-1 text-sm text-ink-soft hover:text-ink"
                >
                  {text.close}
                </button>
              </div>
              <ul className="space-y-4">
                {text.items.map((it) => (
                  <li key={it.key} className="space-y-1.5">
                    <p className="text-sm font-semibold">{it.title}</p>
                    <Swatches k={it.key} text={text} />
                    <p className="text-sm leading-relaxed text-ink-soft">
                      {it.text}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-muted">{text.note}</p>
              <p className="mt-3 flex gap-4 text-sm">
                <Link
                  href="/about/"
                  onClick={() => setOpen(false)}
                  className="text-brand underline-offset-4 hover:underline"
                >
                  {text.links.about}
                </Link>
                <Link
                  href="/glossary/"
                  onClick={() => setOpen(false)}
                  className="text-brand underline-offset-4 hover:underline"
                >
                  {text.links.glossary}
                </Link>
              </p>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
