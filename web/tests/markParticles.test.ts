import { describe, expect, it } from "vitest";

import { buildParticles, DEPTH, inside, polygons, STRIDE } from "@/lib/markParticles";

const away = (p: number[], a: number[], b: number[]) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

describe("markParticles", () => {
  const polys = polygons();
  it("reads the mark as five polygons, one unit tall and centred", () => {
    expect(polys).toHaveLength(5);
    const ys = polys.flat().map((p) => p[1]);
    expect(Math.max(...ys)).toBeCloseTo(0.5, 2);
    expect(Math.min(...ys)).toBeCloseTo(-0.5, 2);
  });
  it("puts every particle on the plate and gives it finite numbers", () => {
    const n = 2000;
    const data = buildParticles(n);
    expect(data).toHaveLength(n * STRIDE);
    expect(data.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < n; i++) {
      const [x, y, z, nx, ny, nz] = data.slice(i * STRIDE);
      expect(Math.abs(z)).toBeLessThanOrEqual(DEPTH / 2 + 1e-6);
      // on a face (inside a polygon) or within a hair of an edge
      const on = polys.some((p) => inside([x, y], p) || p.some((a, k) => away([x, y], a, p[(k + 1) % p.length]) < 0.01));
      expect(on, `${x},${y}`).toBe(true);
      expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 1);
    }
  });
  it("is the same every time", () => {
    expect(buildParticles(50)).toEqual(buildParticles(50));
  });
});
