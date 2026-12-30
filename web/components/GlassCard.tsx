"use client";

import { useEffect, useRef } from "react";

import { GLASS, MAX_STAGGER } from "@/lib/glass";

// Panel (lib/glass.ts) for every page section and stat tile. It rises into place (.card-in in
// globals.css): straight from the server HTML when it is on the first screen, or as it scrolls into
// view when it starts further down. Without script, or with reduced motion, it is simply there.
type Props = React.ComponentProps<"section"> & {
  /** render a div instead of a section (stat tiles, nested panels) */
  tile?: boolean;
  /** stagger order within a grid */
  index?: number;
};

export default function GlassCard({ tile = false, index = 0, className = "", style, ...rest }: Props) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    // below the first screen: hold the entrance, and that of the charts inside, until it is reached
    el.dataset.wait = "";
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        delete el.dataset.wait;
        io.disconnect();
      },
      { rootMargin: "0px 0px -5% 0px" },
    );
    io.observe(el);
    return () => {
      delete el.dataset.wait;
      io.disconnect();
    };
  }, []);
  const props = {
    ...rest,
    className: `card-in ${GLASS} ${tile ? "" : "glass-section p-5 sm:p-7"} ${className}`,
    style: { ...style, "--i": Math.min(index, MAX_STAGGER) } as React.CSSProperties,
  };
  return tile ? (
    <div ref={ref as React.RefObject<HTMLDivElement>} {...(props as React.ComponentProps<"div">)} />
  ) : (
    <section ref={ref} {...props} />
  );
}
