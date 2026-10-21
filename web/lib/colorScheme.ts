// Light / dark theme: the viewer's choice is kept in localStorage; "system" follows the device.
// The resolved theme is written to <html data-theme>, which globals.css and dark: utilities read.

export type ThemePref = "system" | "light" | "dark";
export const THEME_PREFS: ThemePref[] = ["system", "light", "dark"];
export const THEME_KEY = "hyper:theme";
/** browser bar colour per theme: the top of the page backdrop */
const THEME_COLOR = { light: "#f8f9fb", dark: "#0e121a" } as const;

const SYSTEM_DARK = "(prefers-color-scheme: dark)";

/** Runs in <head> before first paint, so the page never flashes the other theme. */
export const THEME_SCRIPT = `try{var p=localStorage.getItem("${THEME_KEY}")}catch(e){}var d=p==="dark"||(p!=="light"&&matchMedia("${SYSTEM_DARK}").matches);document.documentElement.dataset.theme=d?"dark":"light"`;

export function loadThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === "light" || v === "dark") return v;
  } catch {}
  return "system";
}

export function saveThemePref(pref: ThemePref) {
  try {
    if (pref === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {}
}

export function systemDark(): MediaQueryList {
  return window.matchMedia(SYSTEM_DARK);
}

/** How long the theme fade lasts; matches .theme-fading in globals.css. */
const FADE_MS = 2000;
let fadeTimer: ReturnType<typeof setTimeout> | undefined;

/** Switch with a two-second colour fade, so the screen never jumps from dark to light;
 *  instant when the viewer asks for less motion. */
export function switchTheme(pref: ThemePref) {
  const root = document.documentElement;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    applyTheme(pref);
    return;
  }
  clearTimeout(fadeTimer);
  root.classList.add("theme-fading");
  // let the transition rules take hold before the colours change
  requestAnimationFrame(() => {
    applyTheme(pref);
    fadeTimer = setTimeout(() => root.classList.remove("theme-fading"), FADE_MS + 100);
  });
}

export function applyTheme(pref: ThemePref) {
  const theme =
    pref === "system" ? (systemDark().matches ? "dark" : "light") : pref;
  document.documentElement.dataset.theme = theme;
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((m) => m.setAttribute("content", THEME_COLOR[theme]));
}
