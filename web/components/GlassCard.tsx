"use client";

import { motion, useReducedMotion } from "framer-motion";

import { GLASS, MAX_STAGGER } from "@/lib/glass";

// Glass panel (lib/glass.ts) for every page section and stat tile.
// Fades in on load; stays put for people who ask for less motion.
type Props = React.ComponentProps<typeof motion.section> & {
  /** render a div instead of a section (stat tiles, nested panels) */
  tile?: boolean;
  /** stagger order within a grid */
  index?: number;
  /** tighter padding, for pages with many modules (大盤) */
  compact?: boolean;
};

export default function GlassCard({
  tile = false,
  index = 0,
  compact = false,
  className = "",
  ...rest
}: Props) {
  const reduce = useReducedMotion();
  const Tag = tile ? motion.div : motion.section;
  return (
    <Tag
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25, ease: "easeOut", delay: Math.min(index, MAX_STAGGER) * 0.03 }}
      className={`${GLASS} ${tile ? "" : `glass-section ${compact ? "p-4" : "p-5 sm:p-6"}`} ${className}`}
      {...(rest as React.ComponentProps<typeof motion.div>)}
    />
  );
}
