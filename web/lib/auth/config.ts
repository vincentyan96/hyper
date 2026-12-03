// Login settings without the Firebase SDK, safe to import anywhere.
// The web config is public by design; it comes from NEXT_PUBLIC_* in the root .env (next.config.ts).
// Without it, login is switched off and the site works as before.
export const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
export const LINE_CHANNEL_ID = process.env.NEXT_PUBLIC_LINE_CHANNEL_ID ?? "";

export const authEnabled = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
export const lineEnabled = authEnabled && LINE_CHANNEL_ID !== "";

/** localStorage: the viewer signed in or chose to browse without an account, so skip the welcome screen. */
export const AUTH_SEEN_KEY = "auth-seen";

export function authSeen(): boolean {
  try {
    return localStorage.getItem(AUTH_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}
export function markAuthSeen(): void {
  try {
    localStorage.setItem(AUTH_SEEN_KEY, "1");
  } catch {
    // storage blocked: the welcome screen shows again next time
  }
}
export function clearAuthSeen(): void {
  try {
    localStorage.removeItem(AUTH_SEEN_KEY);
  } catch {
    // ignore
  }
}
