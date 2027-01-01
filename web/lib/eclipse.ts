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
  const r = mix(15.5, 21, ramp(p, 0.04, 0.3));

  // One disc slides over the body: out of sight, centred at 0.5, then off again far enough to leave a crescent
  const shadowR = r * mix(1.03, 0.88, ramp(p, 0.6, 1));
  const offset = r * (-2.05 * (1 - ramp(p, 0.12, 0.47)) + 0.44 * ramp(p, 0.52, 0.97));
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
    /** unlit side: solid black in front of the sun, a faint earthshine on the moon */
    shadeOpacity: mix(1, 0.4, ramp(p, 0.62, 1)),
    /** sunlight turns to moonlight after totality, while only a sliver shows */
    moonlight: ramp(p, 0.5, 0.74),
    sunGlow: 1 - ramp(p, 0.2, 0.46),
    moonGlow: ramp(p, 0.6, 0.95),
    /** 1 = rays fully out, 0 = drawn back into the disc */
    rays: 1 - ramp(p, 0.02, 0.24),
    raysDeg: p * 160,
    corona: ramp(p, 0.33, 0.47) * (1 - ramp(p, 0.53, 0.69)),
    coronaDeg: (p - 0.5) * 50,
    diamond: ramp(p, 0.4, 0.45) * (1 - ramp(p, 0.55, 0.6)),
    diamondDeg,
    diamondX: C + r * Math.cos(diamondRad),
    diamondY: C + r * Math.sin(diamondRad),
  };
}

/** How dark the surroundings are. Night comes a little early, so the corona stands on a dark sky. */
export const darkness = (progress: number) => ramp(clamp01(progress), 0, 0.72);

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
