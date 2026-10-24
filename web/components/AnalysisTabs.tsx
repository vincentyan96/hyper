"use client";

import { Children, useEffect, useRef, useState } from "react";

// The stock page's analysis categories, one panel at a time (all panels are in the server HTML).
// A link to "#tab-{id}" opens that tab; a link to any element id inside a panel (old "#valuation"
// links) opens the panel that holds it and scrolls there.
export default function AnalysisTabs({
  label,
  tabs,
  children,
}: {
  label: string;
  tabs: { id: string; label: string }[];
  children: React.ReactNode;
}) {
  const [active, setActive] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const panels = Children.toArray(children);

  useEffect(() => {
    const open = (scroll: boolean) => {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (!hash) return;
      const byTab = tabs.findIndex((t) => `tab-${t.id}` === hash);
      if (byTab >= 0) {
        setActive(byTab);
        if (scroll) bar.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      const target = document.getElementById(hash);
      const panel = target?.closest<HTMLElement>("[data-panel]");
      if (!panel) return;
      setActive(Number(panel.dataset.panel));
      requestAnimationFrame(() => target?.scrollIntoView({ block: "start" }));
    };
    open(false);
    const onHash = () => open(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [tabs]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div
        ref={bar}
        className="sticky top-14 z-30 -mx-4 scroll-mt-14 bg-paper px-4 py-2 sm:-mx-6 sm:px-6"
      >
        <div role="tablist" aria-label={label} className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
          {tabs.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-btn-${t.id}`}
              aria-selected={active === i}
              aria-controls={`tab-panel-${t.id}`}
              onClick={() => {
                setActive(i);
                history.replaceState(null, "", `#tab-${t.id}`);
              }}
              className={`rounded-lg px-2 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${active === i ? "bg-ink font-semibold text-paper" : "bg-surface text-ink-soft hover:bg-rule/60 hover:text-ink"}`}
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
          className="space-y-5 sm:space-y-6"
        >
          {panel}
        </div>
      ))}
    </div>
  );
}
