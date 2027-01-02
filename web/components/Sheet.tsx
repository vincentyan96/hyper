"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/components/AuthProvider";

const CLOSE_MS = 260;
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
/** how far the sheet has to be pulled down to close when let go */
const PULL = 110;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// A full-content sheet that comes up from the bottom edge. A native <dialog>, so the page behind is
// inert, focus stays inside and Esc closes it; its content is in the server HTML all along. The back
// button (or back swipe) closes it too, through a history entry of its own.
// It opens by itself when the page is reached at #id, or at #… of something inside it.
// A modal <dialog> makes everything else on the page inert, the main screen included, so no sheet is
// open while that screen shows: it waits, or steps aside and comes back afterwards.
export default function Sheet({
  id,
  title,
  aside,
  notes,
  editor,
  text,
  trigger,
  wrap,
  children,
}: {
  id: string;
  title: React.ReactNode;
  aside?: React.ReactNode;
  notes?: React.ReactNode;
  /** a second face of the sheet, behind a button in the header row */
  editor?: React.ReactNode;
  text: { close: string; edit: string };
  trigger: (open: () => void) => React.ReactNode;
  wrap: (content: React.ReactNode, close: () => void) => React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const { gateOpen } = useAuth();
  /** closed only because the main screen came up */
  const steppedAside = useRef(false);
  const pull = useRef<{ y: number; dy: number } | null>(null);

  const show = useCallback(() => {
    const el = ref.current;
    if (!el || el.open) return;
    el.showModal();
    el.scrollTop = 0;
    setEditing(false);
    setOpen(true);
    window.history.pushState({ sheet: id }, "");
  }, [id]);

  // slide away, then close for real
  const hide = useCallback(() => {
    const el = ref.current;
    if (steppedAside.current) {
      steppedAside.current = false;
      setOpen(false);
      return;
    }
    if (!el?.open || el.dataset.closing !== undefined) return;
    const done = () => {
      el.close();
      el.getAnimations().forEach((a) => a.cancel());
      el.style.translate = "";
      delete el.dataset.closing;
      setOpen(false);
    };
    if (calm()) return done();
    el.dataset.closing = "";
    el.animate([{ translate: "0 100%" }], { duration: CLOSE_MS, easing: EASE, fill: "forwards" }).onfinish = done;
  }, []);

  // every way of closing goes back over the sheet's history entry, and `popstate` hides it
  const close = useCallback(() => {
    if (window.history.state?.sheet === id) window.history.back();
    else hide();
  }, [id, hide]);

  useEffect(() => {
    if (!open) return;
    const onPop = () => hide();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open, hide]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (gateOpen && el.open) {
      steppedAside.current = true;
      el.close();
    } else if (!gateOpen && steppedAside.current) {
      steppedAside.current = false;
      el.showModal();
    }
  }, [gateOpen]);

  useEffect(() => {
    if (gateOpen) return;
    const check = () => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (!hash) return;
      const target = document.getElementById(hash);
      if (hash !== id && !(target && ref.current?.contains(target))) return;
      // the hash has done its work; left in place it would open the sheet again after closing
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      show();
    };
    // a moment later: the router sets up its history entry and tab groups read the hash first
    let timer = window.setTimeout(check, 0);
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(check, 0);
    };
    window.addEventListener("hashchange", later);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", later);
    };
  }, [id, show, gateOpen]);

  // pulling the header down drags the sheet along
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest("button, a")) return;
    pull.current = { y: e.clientY, dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pull.current || !ref.current) return;
    pull.current.dy = Math.max(0, e.clientY - pull.current.y);
    ref.current.style.translate = `0 ${pull.current.dy}px`;
  };
  const onPointerEnd = () => {
    const dy = pull.current?.dy ?? 0;
    pull.current = null;
    const el = ref.current;
    if (!el || !dy) return;
    if (dy > PULL) return close();
    el.style.translate = "";
    if (!calm()) el.animate([{ translate: `0 ${dy}px` }, { translate: "0 0" }], { duration: CLOSE_MS, easing: EASE });
  };

  // React hands events in the sheet on to the page's own long-press and swipe gestures: stop them here
  const own = (e: React.SyntheticEvent) => e.stopPropagation();
  const content = (
    <>
      <header
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        className="sticky top-0 z-10 touch-none select-none bg-surface/85 px-5 pb-3 pt-2 backdrop-blur-xl"
      >
        <span aria-hidden="true" className="mx-auto mb-3 block h-[5px] w-9 rounded-full bg-bar sm:hidden" />
        <div className="flex items-center gap-3">
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <h2 id={`${id}-sheet`} className="min-w-0 text-[22px] font-bold leading-tight text-ink">
              {title}
            </h2>
            {notes}
          </span>
          {editor && (
            <button
              type="button"
              aria-pressed={editing}
              aria-label={text.edit}
              title={text.edit}
              onClick={() => setEditing(!editing)}
              className={`flex size-9 shrink-0 items-center justify-center rounded-full ${editing ? "bg-button text-on-button" : "bg-ink/[0.07] text-ink-soft dark:bg-white/[0.12]"}`}
            >
              <SlidersHorizontal size={17} aria-hidden="true" />
            </button>
          )}
          <button type="button" aria-label={text.close} onClick={close} className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.07] text-ink-soft dark:bg-white/[0.12]">
            <X size={18} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
        {aside}
      </header>
      <div className="px-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] pt-1">
        {editor && editing && <div className="view-fade">{editor}</div>}
        <div hidden={editing} className="space-y-4">
          {children}
        </div>
      </div>
    </>
  );

  return (
    <>
      {trigger(show)}
      <dialog
        ref={ref}
        aria-labelledby={`${id}-sheet`}
        className="module-sheet"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          // a tap on the dimmed page: outside the sheet, not on an empty part of it
          const r = e.currentTarget.getBoundingClientRect();
          if (e.target === e.currentTarget && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)) close();
        }}
        onTouchStart={own}
        onTouchEnd={own}
        onMouseDown={own}
        onPointerDown={own}
        onKeyDown={own}
      >
        {wrap(content, close)}
      </dialog>
    </>
  );
}
