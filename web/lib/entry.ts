// The main screen (components/MainScreen.tsx) stands before the site at every visit. Passing it is
// remembered for the browser session only, so moving between pages or reloading does not ask again.
// Not in a "use client" module: the layout needs the strings on the server.
export const ENTERED_KEY = "entered";

/** Pages that can be read, or must run, without passing the main screen. */
export const isOpenPage = (path: string) => /^\/(intro|privacy|auth)\//.test(`${path}/`);

/** Runs in <head> before first paint: a class on <html> keeps the main screen hidden once passed. */
export const ENTERED_SCRIPT = `try{if(sessionStorage.getItem("${ENTERED_KEY}"))document.documentElement.classList.add("${ENTERED_KEY}")}catch(e){}`;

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
