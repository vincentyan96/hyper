import { describe, expect, it } from "vitest";

import { C, copperLight, eclipseFrame, darkness, isHex, mixHex, nearest, rubberBand, trackInLens } from "@/lib/eclipse";

const gap = (p: number) => {
  const f = eclipseFrame(p);
  return Math.hypot(f.shadowX - C, f.shadowY - C);
};

describe("eclipseFrame", () => {
  it("starts as a whole sun with its rays out", () => {
    const f = eclipseFrame(0);
    expect(gap(0)).toBeGreaterThan(f.bodyR + f.shadowR);
    expect(f).toMatchObject({ rays: 1, corona: 0, diamond: 0, moonGlow: 0 });
  });
  it("is fully covered at the half-way point, with corona and flash", () => {
    const f = eclipseFrame(0.5);
    expect(gap(0.5) + f.bodyR).toBeLessThanOrEqual(f.shadowR);
    expect(f).toMatchObject({ rays: 0, corona: 1, diamond: 1 });
  });
  it("ends as a crescent", () => {
    const f = eclipseFrame(1);
    expect(gap(1) + f.bodyR).toBeGreaterThan(f.shadowR);
    expect(gap(1)).toBeLessThan(f.bodyR);
    expect(f).toMatchObject({ corona: 0, diamond: 0, shadeOpacity: 0, moonGlow: 1 });
  });
  it("never jumps between neighbouring frames", () => {
    for (let i = 0; i < 1000; i++) {
      const a = eclipseFrame(i / 1000);
      const b = eclipseFrame((i + 1) / 1000);
      for (const k of ["bodyR", "shadowR", "shadowX", "shadowY", "corona", "diamond", "rays", "shadeOpacity"] as const)
        expect(Math.abs(a[k] - b[k]), `${k} at ${i}`).toBeLessThan(0.25);
    }
  });
  it("holds still when the slider overshoots", () => {
    expect(eclipseFrame(1.05)).toEqual(eclipseFrame(1));
    expect(eclipseFrame(-0.05)).toEqual(eclipseFrame(0));
  });
});

it("mixes the surface colours, short hex included", () => {
  expect([darkness(0), darkness(1)]).toEqual([0, 1]);
  expect(mixHex("#000000", "#ffffff", 0.5)).toBe("rgb(128 128 128)");
  expect(mixHex("#f5f5f7", "#000", 0)).toBe("rgb(245 245 247)");
  expect([isHex("#000"), isHex("#f5f5f7"), isHex("red")]).toEqual([true, true, false]);
});
it("snaps to the nearer end and gives a little past it", () => {
  expect([nearest(0.49), nearest(0.5)]).toEqual([0, 1]);
  expect(rubberBand(0.4)).toBe(0.4);
  expect(rubberBand(5)).toBeLessThan(1.07);
  expect(rubberBand(-5)).toBeGreaterThan(-0.07);
});

it("is darkest at the eclipse, and the copper light comes back with the moon", () => {
  expect(darkness(0.5)).toBe(1);
  expect(copperLight(0.5)).toBeLessThan(0.4);
  expect(copperLight(1)).toBe(1);
});
it("keeps the track's round end under the lens and bends it where it runs on", () => {
  const start = trackInLens(0);
  // left end: both corner curves meet in one point on the middle line, 25.5 in from the lens's side
  expect(start).toContain("25.50 92.00L25.50 92.00L25.50 92.00L25.50 92.00");
  // right side: bent outwards, past the lens
  expect(start).toContain("159.00 18.00");
  expect(trackInLens(1)).toContain("125.50 92.00L125.50 92.00");
});
