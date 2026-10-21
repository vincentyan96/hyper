"use client";

import { motion, useReducedMotion } from "framer-motion";

// Glass panel used for every page section and stat tile: frosted, translucent, rounded-2xl.
// Fades in and rises a little on load; stays put for people who ask for less motion.
export const GLASS =
  "rounded-2xl border border-white/60 bg-white/55 shadow-[0_8px_32px_-12px_rgb(20_23_31/0.18)] backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.06] dark:shadow-[0_8px_32px_-12px_rgb(0_0_0/0.6)]";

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
      transition={{ duration: 0.4, ease: "easeOut", delay: index * 0.06 }}
      className={`${GLASS} ${tile ? "" : "glass-section p-[1.375rem] sm:p-[1.875rem]"} ${className}`}
      {...(rest as React.ComponentProps<typeof motion.div>)}
    />
  );
}
