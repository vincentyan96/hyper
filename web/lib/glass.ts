// Panel used for every page section and stat tile: a solid surface one tone step off the page,
// rounded-2xl, no shadow and no blur. Light scheme keeps a faint edge; dark relies on the tone
// step alone. Text colours stay >= 4.5:1.
const GLASS_LIGHT = "border-black/[0.05] bg-surface";
const GLASS_DARK = "dark:border-transparent";
export const GLASS = `rounded-2xl border ${GLASS_LIGHT} ${GLASS_DARK}`;

/** Cap on the grid stagger so long lists do not trail in for seconds. */
export const MAX_STAGGER = 8;
