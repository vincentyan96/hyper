// Light / dark theme: the viewer's choice is kept in localStorage; "system" follows the device.
// The resolved theme is written to <html data-theme>, which globals.css and dark: utilities read.

export type ThemePref = "system" | "light" | "dark";
export const THEME_KEY = "hyper:theme";
/** browser bar colour per theme: the top of the page backdrop */
const THEME_COLOR = { light: "#f4eeec", dark: "#0f0f0f" } as const;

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

export const resolveTheme = (pref: ThemePref): "light" | "dark" =>
  pref === "system" ? (systemDark().matches ? "dark" : "light") : pref;

export function applyTheme(theme: "light" | "dark") {
  document.documentElement.dataset.theme = theme;
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((m) => m.setAttribute("content", THEME_COLOR[theme]));
  repaintStatusBar(THEME_COLOR[theme]);
}

/** Make the iPhone's status bar (the strip with the clock) take the theme's colour.
 * From iOS 26 on it ignores theme-color: WebKit samples an opaque fixed element at the top edge, and
 * only when the page loads or such an element is added or removed, so a mere change of colour leaves the
 * old one standing. A strip in the new colour for two frames makes it look again, and the colour stays
 * (found by open-webui/open-webui#36024 on a device). */
function repaintStatusBar(color: string) {
  if (!document.body || !("standalone" in navigator)) return; // only Safari on iPhone and iPad has it
  const strip = document.createElement("div");
  strip.setAttribute("aria-hidden", "true");
  strip.style.cssText = `position:fixed;top:0;left:0;right:0;height:16px;z-index:2147483647;pointer-events:none;background:${color}`;
  document.body.appendChild(strip);
  requestAnimationFrame(() => requestAnimationFrame(() => strip.remove()));
}
