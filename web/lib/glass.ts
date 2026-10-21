// Glass panel used for every page section and stat tile: frosted, translucent, rounded-2xl,
// a hairline border and a soft shadow. Dark scheme: bg-white/5 + border-white/10; text colours
// stay >= 4.5:1.
const GLASS_LIGHT =
  "border-black/[0.06] bg-white/85 shadow-[0_1px_2px_rgb(16_24_40/0.04),0_4px_16px_-8px_rgb(16_24_40/0.08)]";
const GLASS_DARK = "dark:border-white/10 dark:bg-white/5 dark:shadow-none";
export const GLASS = `rounded-2xl border backdrop-blur-xl ${GLASS_LIGHT} ${GLASS_DARK}`;

/** Same panel from the sm breakpoint up only (stat tiles that are list rows on phones).
 *  Written out in full: Tailwind only generates classes it finds literally in the source. */
export const GLASS_SM =
  "sm:rounded-2xl sm:border sm:backdrop-blur-xl sm:border-black/[0.06] sm:bg-white/85 sm:shadow-[0_1px_2px_rgb(16_24_40/0.04),0_4px_16px_-8px_rgb(16_24_40/0.08)] sm:dark:border-white/10 sm:dark:bg-white/5 sm:dark:shadow-none";

/** Cap on the grid stagger so long lists do not trail in for seconds. */
export const MAX_STAGGER = 8;
