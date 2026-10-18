// Shared between the server layout (inline script) and the client Splash component.
// Must not live in a "use client" module: the server would get a client reference, not the string.
export const SPLASH_SEEN_KEY = "splash-seen";
