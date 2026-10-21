"use client";

import { motion, useReducedMotion } from "framer-motion";

import { GLASS, MAX_STAGGER } from "@/lib/glass";

// Glass panel (lib/glass.ts) for every page section and stat tile.
// Fades in and rises a little on load; stays put for people who ask for less motion.
type Props = React.ComponentProps<typeof motion.section> & {
  /** render a div instead of a section (stat tiles, nested panels) */
  tile?: boolean;
  /** stagger order within a grid */
  index?: number;
};

export default function GlassCard({
  tile = false,
  index = 0,
  className = "",
  ...rest
}: Props) {
  const reduce = useReducedMotion();
  const Tag = tile ? motion.div : motion.section;
  return (
    <Tag
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut", delay: Math.min(index, MAX_STAGGER) * 0.06 }}
      className={`${GLASS} ${tile ? "" : "glass-section p-[1.375rem] sm:p-[1.875rem]"} ${className}`}
      {...(rest as React.ComponentProps<typeof motion.div>)}
    />
  );
}
