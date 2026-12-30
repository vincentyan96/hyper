"use client";

import { type MotionValue, useReducedMotion, useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";

// A statement that lights up character by character with the scroll, at reading pace.
export default function ScrollText({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });
  const chars = [...text];
  return (
    <p ref={ref} className="intro-statement">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {still ? text : chars.map((c, i) => <Char key={i} progress={scrollYProgress} from={i / chars.length} to={Math.min(1, (i + 5) / chars.length)} c={c} />)}
      </span>
    </p>
  );
}

function Char({ progress, from, to, c }: { progress: MotionValue<number>; from: number; to: number; c: string }) {
  const opacity = useTransform(progress, [from, to], [0.16, 1]);
  return <m.span style={{ opacity }}>{c}</m.span>;
}
