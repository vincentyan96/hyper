"use client";

import { animate, type MotionValue, motionValue } from "motion/react";

import { SWITCH_EASE, SWITCH_S } from "@/components/eclipse/EclipseToggle";
import { applyTheme } from "@/lib/colorScheme";
import { clamp01, copperLight, darkness, isHex, mixHex } from "@/lib/eclipse";

// The page's colours follow the theme switch: between light (0) and dark (1) the surfaces of
// globals.css are set on <html> part of the way, and at either end the inline values are dropped again
// and the stylesheet takes over. Text and accents change over in one step when the page is half way:
// fading them as well would make them meet the surface colour and vanish.

const SURFACES = ["paper", "surface", "rule", "bar", "navy"].map((name) => `--color-${name}`);

type Mix = { prop: string; light: string; dark: string };
let mixes: Mix[] | null = null;
let progress: MotionValue<number> | null = null;

/** The two colour sets, read from the stylesheet itself so they are written down only once. */
function readMixes(root: HTMLElement): Mix[] {
  const now = root.dataset.theme;
  const moving = root.dataset.themeMoving;
  root.dataset.themeMoving = ""; // no colour transition may start from the switch back and forth
  const read = (theme: string) => {
    root.dataset.theme = theme;
    const style = getComputedStyle(root);
    return SURFACES.map((prop) => style.getPropertyValue(prop).trim());
  };
  const light = read("light");
  const dark = read("dark");
  root.dataset.theme = now;
  void getComputedStyle(root).color;
  if (moving === undefined) delete root.dataset.themeMoving;
  return SURFACES.map((prop, i) => ({ prop, light: light[i], dark: dark[i] })).filter(
    (m) => m.light !== m.dark && [m.light, m.dark].every((c) => isHex(c)),
  );
}

function paint(value: number) {
  const root = document.documentElement;
  const p = clamp01(value);
  const moving = root.dataset.themeMoving !== undefined;
  const silk = (theme: string) => document.querySelector<HTMLElement>(`.silk-${theme}`);
  if (p === 0 || p === 1) {
    const theme = p === 1 ? "dark" : "light";
    // also reached in one step, without moving, when the viewer asks for less motion
    if (!moving && root.dataset.theme === theme) return;
    mixes?.forEach((m) => root.style.removeProperty(m.prop));
    for (const theme of ["light", "dark"]) silk(theme)?.style.removeProperty("opacity");
    delete root.dataset.themeMoving;
    // set even when unchanged: charts that read colours once watch this attribute
    applyTheme(theme);
    return;
  }
  mixes ??= readMixes(root);
  if (!moving) root.dataset.themeMoving = "";
  const night = darkness(p);
  const theme = night >= 0.5 ? "dark" : "light";
  if (root.dataset.theme !== theme) applyTheme(theme);
  for (const m of mixes) root.style.setProperty(m.prop, mixHex(m.light, m.dark, night));
  silk("light")?.style.setProperty("opacity", (1 - night).toFixed(3));
  silk("dark")?.style.setProperty("opacity", (night * copperLight(p)).toFixed(3));
}

/** One value for every switch on the page. Browser only. */
export function themeProgress(): MotionValue<number> {
  if (!progress) {
    const root = document.documentElement;
    const theme = root.dataset.theme === "dark" ? "dark" : "light";
    applyTheme(theme); // the browser bar follows the choice too, not only the device
    progress = motionValue(theme === "dark" ? 1 : 0);
    progress.on("change", paint);
    // ahead of time, so the first tap does not wait for it
    const prepare = () => {
      mixes ??= readMixes(root);
    };
    if ("requestIdleCallback" in window) window.requestIdleCallback(prepare, { timeout: 3000 });
    else setTimeout(prepare, 1200);
  }
  return progress;
}

/** Go to a theme without a tap on the switch (the system setting changed). */
export function moveTheme(theme: "light" | "dark") {
  const value = themeProgress();
  const to = theme === "dark" ? 1 : 0;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) jump(value, to);
  else animate(value, to, { duration: SWITCH_S, ease: SWITCH_EASE });
}

function jump(value: MotionValue<number>, to: number) {
  value.stop();
  value.set(to);
}
