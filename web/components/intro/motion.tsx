"use client";

import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import * as m from "motion/react-m";

// Building blocks of the introduction page's motion. One curve for everything that arrives, a soft
// spring for things that settle, and stagger from the group, so no section sets timings of its own.
export const EASE = [0.16, 1, 0.3, 1] as const;

/** Loads the animation engine once for the page; "user" follows the device's reduced-motion setting. */
export function MotionRoot({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: 1, ease: EASE }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

const group = { hidden: {}, shown: { transition: { staggerChildren: 0.09 } } };
const item = {
  hidden: { opacity: 0, y: 44, scale: 0.98 },
  shown: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 70, damping: 18, mass: 0.9 } },
} as const;

/** Its Rise children come up one after another, once, when the group scrolls into view. */
export function RiseGroup({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <m.div className={className} variants={group} initial="hidden" whileInView="shown" viewport={{ once: true, amount: 0.12 }}>
      {children}
    </m.div>
  );
}

export function Rise({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <m.div data-rise className={className} variants={item}>
      {children}
    </m.div>
  );
}

/** Comes up when it scrolls into view itself; `order` is its place in the row, for the stagger. */
export function RiseAlone({ order = 0, className, children }: { order?: number; className?: string; children: React.ReactNode }) {
  return (
    <m.div
      data-rise
      className={className}
      initial={item.hidden}
      whileInView={{ ...item.shown, transition: { ...item.shown.transition, delay: order * 0.11 } }}
      viewport={{ once: true, amount: 0.15 }}
    >
      {children}
    </m.div>
  );
}
