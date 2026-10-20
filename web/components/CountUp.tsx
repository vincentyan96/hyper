"use client";

import { useEffect, useState } from "react";

// Number that counts up when it first appears (at most 600 ms, spec 2.5).
// Shows the final value straight away when the reader prefers reduced motion.
export default function CountUp({ value, format, ms = 600 }: { value: number; format: (v: number) => string; ms?: number }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - start) / Math.min(ms, 600), 1);
      setShown(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <span className="tabular-nums">{format(shown)}</span>;
}
