"use client";

import { Children, useEffect, useRef, useState } from "react";

import SlideThumb from "@/components/SlideThumb";

// The stock page's analysis categories, one panel at a time (all panels are in the server HTML).
// A link to "#tab-{id}" opens that tab; a link to any element id inside a panel (old "#valuation"
// links) opens the panel that holds it and scrolls there.
export default function AnalysisTabs({
  label,
  tabs,
  moved = {},
  children,
}: {
  label: string;
  tabs: { id: string; label: string }[];
  /** former tab id → the tab that holds its content now, for old links */
  moved?: Record<string, string>;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const panels = Children.toArray(children);

  useEffect(() => {
    const open = (scroll: boolean) => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (!hash) return;
      const asked = hash.replace(/^tab-/, "");
      const byTab = hash.startsWith("tab-") ? tabs.findIndex((t) => t.id === (moved[asked] ?? asked)) : -1;
      if (byTab >= 0) {
        setActive(byTab);
        if (scroll) bar.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      const target = document.getElementById(hash);
      const panel = target?.closest<HTMLElement>("[data-panel]");
      if (!panel) return;
      setActive(Number(panel.dataset.panel));
      // after the panel has rendered: a hidden one has no place to scroll to
      window.setTimeout(() => target?.scrollIntoView({ block: "start" }), 60);
    };
    open(false);
    const onHash = () => open(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [tabs, moved]);

  // glass only while the bar is stuck under the header; at rest it stands on the page like the rest
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setStuck(e.intersectionRatio < 1 && e.boundingClientRect.top < 60), {
      rootMargin: "-57px 0px 0px 0px",
      threshold: [1],
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="space-y-5">
      <div
        ref={bar}
        className={`sticky top-14 z-30 -mx-5 ${stuck ? "glass" : ""} scroll-mt-14 border-0 px-5 py-2.5 sm:-mx-8 sm:px-8`}
      >
        <div role="tablist" aria-label={label} className="relative grid grid-cols-3 gap-2 sm:grid-cols-6">
          <SlideThumb active={active} className="z-[1] rounded-full bg-ink" />
          {tabs.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              data-seg
              id={`tab-btn-${t.id}`}
              aria-selected={active === i}
              aria-controls={`tab-panel-${t.id}`}
              onClick={() => {
                setActive(i);
                history.replaceState(null, "", `#tab-${t.id}`);
              }}
              className={`relative rounded-full px-1 py-2.5 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${active === i ? "z-[2] bg-ink font-semibold text-paper in-data-[thumb]:bg-transparent" : "bg-surface text-ink-soft hover:bg-rule/60 hover:text-ink"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {panels.map((panel, i) => (
        <div
          key={tabs[i]?.id ?? i}
          role="tabpanel"
          id={`tab-panel-${tabs[i]?.id}`}
          data-panel={i}
          aria-labelledby={`tab-btn-${tabs[i]?.id}`}
          hidden={active !== i}
          className="space-y-3 sm:space-y-4"
        >
          {panel}
        </div>
      ))}
    </div>
  );
}
