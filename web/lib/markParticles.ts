// Where the particles of the sign-in screen stand (components/LogoParticles.tsx): on the surface of the
// HY mark cut out of a thick plate, and, before that, in a spiral galaxy. Pure numbers, no WebGL.
import { MARK_H, MARK_PATH, MARK_W } from "@/lib/brand";

type Point = [number, number];

/** plate thickness, in heights of the mark */
export const DEPTH = 0.2;
/** numbers per particle: mark xyz, normal xyz, galaxy xyz, scatter direction xyz, random, brightness */
export const STRIDE = 14;

/** The polygons of an `M x,y L x,y … Z` path, centred, one mark height tall, y up. */
export function polygons(path = MARK_PATH): Point[][] {
  return path
    .split("Z")
    .filter((p) => p.trim())
    .map((p) =>
      (p.match(/-?[\d.]+,-?[\d.]+/g) ?? []).map((xy) => {
        const [x, y] = xy.split(",").map(Number);
        return [(x - MARK_W / 2) / MARK_H, (MARK_H / 2 - y) / MARK_H] as Point;
      }),
    );
}

export function inside([x, y]: Point, poly: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Small seeded generator, so the same picture comes out every time. */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildParticles(count: number, seed = 5): Float32Array {
  const rnd = random(seed);
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 1.15;
  const polys = polygons();
  const edges = polys.flatMap((poly) =>
    poly.map((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n: Point = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
      // outward: a step along the normal leaves the polygon
      const mid: Point = [(a[0] + b[0]) / 2 + n[0] * 0.002, (a[1] + b[1]) / 2 + n[1] * 0.002];
      return { a, b, len, n: (inside(mid, poly) ? [-n[0], -n[1]] : n) as Point };
    }),
  );
  const around = edges.reduce((s, e) => s + e.len, 0);
  const onEdge = () => {
    let at = rnd() * around;
    const e = edges.find((x) => (at -= x.len) <= 0) ?? edges[edges.length - 1];
    const t = rnd();
    return { e, x: e.a[0] + (e.b[0] - e.a[0]) * t, y: e.a[1] + (e.b[1] - e.a[1]) * t };
  };
  const wide = MARK_W / MARK_H;
  const onFace = (): Point => {
    for (;;) {
      const p: Point = [(rnd() - 0.5) * wide, rnd() - 0.5];
      if (polys.some((poly) => inside(p, poly))) return p;
    }
  };

  const out = new Float32Array(count * STRIDE);
  for (let i = 0; i < count; i++) {
    const kind = rnd();
    const side = rnd() < 0.62 ? 1 : -1; // more on the front
    let mark: number[];
    let normal: number[];
    let bright: number;
    if (kind < 0.46) {
      const [x, y] = onFace();
      mark = [x, y, (side * DEPTH) / 2];
      normal = [0, 0, side];
      bright = 0.55 + 0.35 * rnd();
    } else if (kind < 0.72) {
      const { e, x, y } = onEdge();
      mark = [x, y, (rnd() - 0.5) * DEPTH];
      normal = [e.n[0], e.n[1], 0];
      bright = 0.45 + 0.25 * rnd();
    } else {
      // the outline of both faces: what makes the shape readable
      const { e, x, y } = onEdge();
      mark = [x + gauss() * 0.0025, y + gauss() * 0.0025, (side * DEPTH) / 2];
      normal = [e.n[0] * 0.5, e.n[1] * 0.5, side * 0.87];
      bright = 1;
    }

    // two spiral arms, a loose disc and a bulge
    const part = rnd();
    let g: number[];
    if (part < 0.13) g = [gauss() * 0.07, gauss() * 0.075, gauss() * 0.07];
    else {
      const t = Math.sqrt(rnd());
      const arm = part < 0.72 ? 0.014 + 0.02 * t : 0.13;
      const a = t * 7.4 + (rnd() < 0.5 ? 0 : Math.PI);
      const r = 0.07 + 0.72 * t;
      g = [Math.cos(a) * r + gauss() * arm, gauss() * 0.014, Math.sin(a) * r + gauss() * arm];
    }

    const z = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const q = Math.sqrt(1 - z * z);
    out.set([...mark, ...normal, ...g, Math.cos(a) * q, Math.sin(a) * q, z, rnd(), bright], i * STRIDE);
  }
  return out;
}
