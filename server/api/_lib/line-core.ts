// Pure parts of the LINE login function: request checks and the Firebase user id.
// Kept free of the SDKs so they can be unit tested (web/tests/line-login.test.ts).

/** Only our own sign-in return page may receive LINE's code. */
export function checkLineRequest(
  body: unknown,
  allowedOrigins: readonly string[],
): { code: string; redirectUri: string } | string {
  const b = body as { code?: unknown; redirect_uri?: unknown } | null;
  if (!b || typeof b.code !== "string" || typeof b.redirect_uri !== "string") return "bad_request";
  if (b.code.length === 0 || b.code.length > 512 || !/^[A-Za-z0-9._~-]+$/.test(b.code)) return "bad_request";
  let url: URL;
  try {
    url = new URL(b.redirect_uri);
  } catch {
    return "bad_request";
  }
  if (!allowedOrigins.includes(url.origin) || url.pathname !== "/auth/finish/" || url.search || url.hash)
    return "bad_redirect";
  return { code: b.code, redirectUri: b.redirect_uri };
}

/** LINE user id → Firebase uid; the prefix keeps LINE accounts apart from other providers. */
export function lineUid(sub: string): string {
  return `line:${sub}`;
}

/** Profile fields to copy to the Firebase user (LINE allows long names; Firebase caps at 256). */
export function lineProfile(p: { name?: unknown; picture?: unknown }): { displayName?: string; photoURL?: string } {
  const out: { displayName?: string; photoURL?: string } = {};
  if (typeof p.name === "string" && p.name.trim()) out.displayName = p.name.trim().slice(0, 100);
  if (typeof p.picture === "string" && /^https:\/\//.test(p.picture)) out.photoURL = p.picture;
  return out;
}
