// Glass panel used for every page section and stat tile: frosted, translucent, rounded-2xl.
// Dark scheme: bg-white/5 + border-white/10 over the navy paper; text colours stay >= 4.5:1.
export const GLASS =
  "rounded-2xl border border-white/60 bg-white/55 shadow-[0_8px_32px_-12px_rgb(20_23_31/0.18)] backdrop-blur-xl dark:border-white/10 dark:bg-white/5 dark:shadow-[0_8px_32px_-12px_rgb(0_0_0/0.6)]";

/** Cap on the grid stagger so long lists do not trail in for seconds. */
export const MAX_STAGGER = 8;
