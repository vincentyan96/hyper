"use client";

import { useCallback, useLayoutEffect, useRef } from "react";

const MOVE = { duration: 420, easing: "cubic-bezier(0.32, 0.72, 0, 1)" };

/** Items that change place glide there instead of jumping. Put `item(id)` on each as its ref, and call
 * `capture()` just before the change that moves them. With reduced motion they are simply there. */
export function useFlip() {
  const nodes = useRef(new Map<string, HTMLElement>());
  const before = useRef<Map<string, DOMRect> | null>(null);
  const capture = useCallback(() => {
    before.current = new Map([...nodes.current].map(([id, el]) => [id, el.getBoundingClientRect()]));
  }, []);
  // after every render; only one that follows a capture moves anything
  useLayoutEffect(() => {
    const old = before.current;
    before.current = null;
    if (!old || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [id, el] of nodes.current) {
      const from = old.get(id);
      if (!from) continue;
      const to = el.getBoundingClientRect();
      const [x, y] = [from.left - to.left, from.top - to.top];
      if (Math.abs(x) > 1 || Math.abs(y) > 1) el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], MOVE);
    }
  });
  const item = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) nodes.current.set(id, el);
      else nodes.current.delete(id);
    },
    [],
  );
  return { item, capture };
}
