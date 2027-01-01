// The main screen (components/MainScreen.tsx) stands before the site every time it is opened or
// reloaded. Moving between pages does not load the site again, so it is not asked then; only going back
// to it from another site is recognised here and let through.
// Not in a "use client" module: the layout needs the strings on the server.
export const ENTERED_KEY = "entered";

/** Pages that can be read, or must run, without passing the main screen. */
export const isOpenPage = (path: string) => /^\/(intro|privacy|auth)\//.test(`${path}/`);

/** Runs in <head> before first paint: a class on <html> keeps the main screen hidden for someone coming back. */
export const ENTERED_SCRIPT = `try{var n=performance.getEntriesByType("navigation")[0];if(n&&n.type==="back_forward"&&sessionStorage.getItem("${ENTERED_KEY}"))document.documentElement.classList.add("${ENTERED_KEY}")}catch(e){}`;

export const hasEntered = () => document.documentElement.classList.contains(ENTERED_KEY);

export function setEntered(on: boolean): void {
  document.documentElement.classList.toggle(ENTERED_KEY, on);
  try {
    if (on) sessionStorage.setItem(ENTERED_KEY, "1");
    else sessionStorage.removeItem(ENTERED_KEY);
  } catch {
    // storage blocked (private mode): the main screen shows on each load
  }
}
