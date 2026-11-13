"use client";

import { useEffect, type RefObject } from "react";

/**
 * Show the panel that holds the element the URL hash points at (e.g. /market/#industry-map from the
 * industry page's back link), then scroll to it: a hidden panel's target cannot be scrolled to by the
 * browser itself. Nested tab groups each switch to their own panel.
 */
export function useHashPanel(panels: RefObject<(HTMLElement | null)[]>, setActive: (i: number) => void) {
  useEffect(() => {
    const check = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const target = document.getElementById(id);
      if (!target) return;
      const i = (panels.current ?? []).findIndex((p) => p?.contains(target));
      if (i < 0) return;
      setActive(i);
      // after the panel (and any folded section opened by the same hash) has rendered
      window.setTimeout(() => target.scrollIntoView({ block: "start" }), 60);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [panels, setActive]);
}
