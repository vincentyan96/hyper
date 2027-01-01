// Geometry and light of the eclipse theme switch. Everything drawn is a function of one number,
// progress: 0 = light (sun), 0.5 = total eclipse, 1 = dark (crescent moon). No time, no state, so
// any frame can be inspected by setting progress by hand.

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** 0 before `a`, 1 after `b`, smooth in between */
export const ramp = (x: number, a: number, b: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The shadow disc crosses from lower left to upper right (degrees, SVG axes: y points down). */
const PATH_DEG = -40;
/** centre of the 100 × 100 drawing */
export const C = 50;

export type EclipseFrame = ReturnType<typeof eclipseFrame>;

export function eclipseFrame(progress: number) {
  const p = clamp01(progress); // the slider may overshoot; the sky does not
  const r = mix(12.4, 21, ramp(p, 0.04, 0.3));

  // One disc slides over the body: out of sight, centred at 0.5, then off again far enough to leave a crescent
  const shadowR = r * mix(1.03, 0.86, ramp(p, 0.6, 1));
  const offset = r * (-2.05 * (1 - ramp(p, 0.12, 0.47)) + 0.5 * ramp(p, 0.52, 0.97));
  const path = (PATH_DEG * Math.PI) / 180;

  // The last bead of sunlight is on the side the shadow reaches last, the first one on the side it
  // leaves first; in between the flash runs half way round the rim.
  const diamondDeg = PATH_DEG + 180 * clamp01((p - 0.41) / 0.18);
  const diamondRad = (diamondDeg * Math.PI) / 180;

  return {
    bodyR: r,
    shadowR,
    shadowX: C + offset * Math.cos(path),
    shadowY: C + offset * Math.sin(path),
    /** the covered part: a grey veil while partial, solid at totality, gone on the moon */
    shadeOpacity: mix(0.5, 1, ramp(p, 0.3, 0.46)) * (1 - ramp(p, 0.54, 0.76)),
    sunGlow: 1 - ramp(p, 0.2, 0.46),
    moonGlow: ramp(p, 0.56, 0.9),
    /** 1 = rays fully out, 0 = drawn back into the disc */
    rays: 1 - ramp(p, 0.02, 0.24),
    corona: ramp(p, 0.33, 0.47) * (1 - ramp(p, 0.53, 0.69)),
    coronaDeg: (p - 0.5) * 50,
    diamond: ramp(p, 0.4, 0.45) * (1 - ramp(p, 0.55, 0.6)),
    diamondDeg,
    diamondX: C + r * Math.cos(diamondRad),
    diamondY: C + r * Math.sin(diamondRad),
  };
}

/** How dark the surroundings are: the whole change is between light and the eclipse, which stands on a black sky. */
export const darkness = (progress: number) => ramp(clamp01(progress), 0.02, 0.48);

/** How bright the copper light on the dark backdrop is: it goes down with the sun and comes back with the moon. */
export const copperLight = (progress: number) => mix(0.3, 1, ramp(clamp01(progress), 0.54, 1));

// ---------- Shape, in em of the track height ----------
// The slider is a lens, taller than the track and standing a little past either end of it.
export const TRACK_W = 2.7;
export const THUMB_W = 1.51;
export const THUMB_H = 1.84;
const PAD = (THUMB_W - 1) / 2;
/** whole switch, track plus what the lens stands out */
export const SWITCH_W = TRACK_W + 2 * PAD;

/**
 * The track as seen through the lens, as a path in hundredths of an em from the lens's top left corner.
 * Where the track ends under the lens it keeps its round end; where it runs on, the lens bends its
 * edges up and down along the rim. One curve per corner, moved point by point between the two.
 */
export function trackInLens(progress: number): string {
  const w = THUMB_W * 100;
  const mid = (THUMB_H * 100) / 2;
  const from = (PAD - (SWITCH_W - THUMB_W) * progress) * 100;
  const to = from + TRACK_W * 100;
  // distances from one side of the lens; y is measured from the middle line, upwards
  const corner = (end: number) => {
    const t = ramp(-end, -6, 42);
    const at = (round: [number, number], bent: [number, number]) => [mix(round[0], bent[0], t), mix(round[1], bent[1], t)] as const;
    return [at([end + 50, 50], [36, 50]), at([end + 22.4, 50], [22, 50]), at([end, 27.6], [15, 56]), at([end, 0], [18, 70]), at([end, 0], [-8, 74])];
  };
  const point = (side: 1 | -1, up: 1 | -1) => ([x, y]: readonly [number, number]) => `${(side === 1 ? x : w - x).toFixed(2)} ${(mid - up * y).toFixed(2)}`;
  const l = corner(from);
  const r = corner(w - to);
  const go = (side: 1 | -1, up: 1 | -1, c: typeof l) => c.map(point(side, up));
  const [tl, bl, tr, br] = [go(1, 1, l), go(1, -1, l), go(-1, 1, r), go(-1, -1, r)];
  return `M${tl[0]}C${tl[1]} ${tl[2]} ${tl[3]}L${tl[4]}L${bl[4]}L${bl[3]}C${bl[2]} ${bl[1]} ${bl[0]}L${br[0]}C${br[1]} ${br[2]} ${br[3]}L${br[4]}L${tr[4]}L${tr[3]}C${tr[2]} ${tr[1]} ${tr[0]}Z`;
}

export const isHex = (c: string) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c);

/** Hex to hex, `t` of the way; short forms too, which the production build writes (#000) */
export function mixHex(a: string, b: string, t: number): string {
  const at = (hex: string, i: number) =>
    parseInt(hex.length === 4 ? hex[1 + i].repeat(2) : hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(mix(at(a, i), at(b, i), t))).join(" ")})`;
}

/** Resistance past either end, so the slider gives a little instead of stopping dead. */
export function rubberBand(p: number): number {
  const give = (over: number) => 0.06 * (1 - Math.exp(-over / 0.12));
  if (p < 0) return -give(-p);
  if (p > 1) return 1 + give(p - 1);
  return p;
}

/** the nearer end */
export const nearest = (p: number): 0 | 1 => (p >= 0.5 ? 1 : 0);
