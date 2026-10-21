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
  /** panel classes; defaults to GLASS (GLASS_SM for tiles that are list rows on phones) */
  surface?: string;
};

export default function GlassCard({
  tile = false,
  index = 0,
  surface = GLASS,
  className = "",
  ...rest
}: Props) {
  const reduce = useReducedMotion();
  const Tag = tile ? motion.div : motion.section;
  return (
    <Tag
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut", delay: Math.min(index, MAX_STAGGER) * 0.05 }}
      className={`${surface} ${tile ? "" : "glass-section p-5 sm:p-6"} ${className}`}
      {...(rest as React.ComponentProps<typeof motion.div>)}
    />
  );
}
