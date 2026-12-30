"use client";

import { useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";

// The product panel under the headline: it lies back a little on arrival and stands up, growing to
// full size, as the page is scrolled.
export default function HeroStage({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.9", "start 0.2"] });
  const p = useSpring(scrollYProgress, { stiffness: 120, damping: 28, restDelta: 0.001 });
  const rotateX = useTransform(p, [0, 1], [22, 0]);
  const scale = useTransform(p, [0, 1], [0.9, 1]);
  return (
    <div ref={ref} className="[perspective:1400px]">
      <m.div style={still ? undefined : { rotateX, scale, transformOrigin: "50% 0%" }}>{children}</m.div>
    </div>
  );
}
