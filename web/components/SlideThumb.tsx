"use client";

import { useLayoutEffect, useRef } from "react";

// The highlight behind the chosen button of a segmented control or tab bar. It slides from the old
// choice to the new one. Put it first inside a `relative` container whose buttons carry data-seg;
// the chosen button shows its own background until the thumb is placed (server HTML, no script):
//   className="relative z-[1] ... in-data-[thumb]:bg-transparent"
export default function SlideThumb({ active, className }: { active: number; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const thumb = ref.current;
    const box = thumb?.parentElement;
    if (!thumb || !box) return;
    const place = () => {
      const seg = box.querySelectorAll<HTMLElement>(":scope > [data-seg]")[active];
      if (!seg || !seg.offsetWidth) {
        // nothing chosen, or inside a hidden tab: drop the thumb so it does not slide in from afar
        delete box.dataset.thumb;
        thumb.style.opacity = "0";
        return;
      }
      const first = box.dataset.thumb === undefined;
      if (first) thumb.style.transition = "none";
      thumb.style.width = `${seg.offsetWidth}px`;
      thumb.style.height = `${seg.offsetHeight}px`;
      thumb.style.transform = `translate(${seg.offsetLeft}px, ${seg.offsetTop}px)`;
      thumb.style.opacity = "1";
      box.dataset.thumb = "";
      if (first) {
        void thumb.offsetWidth; // apply the first position before transitions are switched back on
        thumb.style.transition = "";
      }
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(box);
    return () => ro.disconnect();
  }, [active]);
  return <span ref={ref} aria-hidden="true" className={`slide-thumb pointer-events-none absolute left-0 top-0 opacity-0 ${className}`} />;
}
