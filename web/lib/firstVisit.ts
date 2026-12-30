// A first-time visitor who opens the home page sees the introduction first (/intro/); its button leads
// back here. Anyone who has been on the site before, and every link to a page of its own, goes straight in.
export const INTRO_SEEN_KEY = "intro-seen";
/** on <html> while the home page hands over to the introduction: nothing is drawn, nothing marked as seen */
export const TO_INTRO_CLASS = "to-intro";

/** traces an earlier visit leaves on the device: the introduction, the welcome screen, saved lists */
export const VISIT_KEYS = [INTRO_SEEN_KEY, "auth-seen", "install-seen", "portfolio-v2", "watchlist-v1"];

/** whether a page load should go to the introduction */
export function goesToIntro(path: string, hash: string, seen: (key: string) => boolean): boolean {
  return path === "/" && hash === "" && !VISIT_KEYS.some(seen);
}

/** The same rule, run in <head> before anything is painted. Blocked storage counts as seen: without it
 * the introduction could never be marked as read, and its button would lead back to itself. */
export const FIRST_VISIT_SCRIPT = `try{var l=location,k=${JSON.stringify(VISIT_KEYS)},s=localStorage;if(l.pathname.indexOf("/intro")===0)s.setItem("${INTRO_SEEN_KEY}","1");else if(l.pathname==="/"&&!l.hash&&!k.some(function(x){return s.getItem(x)!==null})){document.documentElement.classList.add("${TO_INTRO_CLASS}");l.replace("/intro/"+l.search)}}catch(e){}`;
