"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useLayoutEffect } from "react";

// Moving from a list row to its page with the logo, name and price travelling to their new places
// (View Transitions). Elements marked data-move="logo" in the row pair up with .move-logo on the page.
// A browser without it, or a reader who asked for less motion, simply gets the page.
let arrived: (() => void) | null = null;
/** never hold the old picture longer than this while the page loads */
const WAIT_MS = 600;

type Doc = Document & { startViewTransition?: (run: () => Promise<void>) => { finished: Promise<void> } };

export function useSharedMove() {
  const router = useRouter();
  return useCallback(
    (href: string, row: HTMLElement) => {
      const doc = document as Doc;
      if (!doc.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        router.push(href);
        return;
      }
      const parts = [...row.querySelectorAll<HTMLElement>("[data-move]")];
      parts.forEach((el) => (el.style.viewTransitionName = `move-${el.dataset.move}`));
      const clear = () => parts.forEach((el) => (el.style.viewTransitionName = ""));
      doc
        .startViewTransition(
          () =>
            new Promise<void>((resolve) => {
              const done = () => {
                arrived = null;
                clear();
                resolve();
              };
              arrived = done;
              window.setTimeout(done, WAIT_MS);
              router.push(href);
            }),
        )
        .finished.catch(() => {});
    },
    [router],
  );
}

/** Placed once in the layout: says when the new page is on screen. */
export function MoveArrival() {
  const path = usePathname();
  useLayoutEffect(() => arrived?.(), [path]);
  return null;
}
