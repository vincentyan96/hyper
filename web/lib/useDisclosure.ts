"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const OPEN_MS = 420;
const CLOSE_MS = 280;
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

/** Open/closed state of a folding block whose height follows along. Spread `body` on the wrapper:
 * it stays `hidden` while closed, so closed content is out of the tab order and links to an id
 * inside it still work. A tap in mid-movement turns it round from where it is. */
export function useDisclosure(initial: boolean) {
  const [open, setOpen] = useState(initial);
  const [shown, setShown] = useState(initial);
  const ref = useRef<HTMLDivElement>(null);
  const anim = useRef<Animation | null>(null);
  const from = useRef<number | null>(null);

  /** `height`: what the block takes the place of, so opening starts from there and nothing jumps */
  const set = useCallback((next: boolean, height = 0) => {
    const el = ref.current;
    from.current = el && !el.hidden ? el.getBoundingClientRect().height : height;
    setOpen(next);
    if (next) setShown(true);
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    const start = from.current;
    if (!el || start === null) return; // first render: nothing moves
    from.current = null;
    anim.current?.cancel();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !el.animate) {
      if (!open) setShown(false);
      return;
    }
    const end = open ? el.scrollHeight : 0;
    const a = el.animate(
      [
        { height: `${start}px`, opacity: start ? 1 : 0, overflow: "hidden" },
        { height: `${end}px`, opacity: open ? 1 : 0, overflow: "hidden" },
      ],
      { duration: open ? OPEN_MS : CLOSE_MS, easing: EASE, fill: open ? "none" : "forwards" },
    );
    anim.current = a;
    a.onfinish = () => {
      if (!open) setShown(false);
    };
  }, [open]);

  // the closing animation holds height 0 until `hidden` has taken over
  useEffect(() => {
    if (!shown) anim.current?.cancel();
  }, [shown]);

  return { open, setOpen: set, body: { ref, hidden: !shown } };
}
