// POST /api/line-login: finish a LINE login (Vercel Function).
// The page sends LINE's authorization code; we exchange it with LINE, verify the ID token, make sure
// a Firebase user "line:<LINE user id>" exists, and return a Firebase custom token for the page to
// sign in with. Nothing else about the LINE account is stored (no email, no access token).
import { checkLineRequest, lineProfile, lineUid } from "./_lib/line-core.js";
import { ALLOWED_ORIGINS, makeLimiter } from "./_lib/recognize-core.js";

const allow = makeLimiter(30);

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });

// loaded on first use: firebase-admin is large and pulls in ES-module-only dependencies
async function adminAuth() {
  const { cert, getApps, initializeApp } = await import("firebase-admin/app");
  const { getAuth } = await import("firebase-admin/auth");
  if (!getApps().length) initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT ?? "")) });
  return getAuth();
}

async function linePost(path: string, form: Record<string, string>): Promise<Record<string, unknown>> {
  const res = await fetch(`https://api.line.me/oauth2/v2.1/${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    console.error("line", path, res.status, body.error, body.error_description);
    throw new Error("line_rejected");
  }
  return body;
}

export async function POST(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return json(403, { error: "forbidden" });
  const channelId = process.env.LINE_CHANNEL_ID;
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!channelId || !secret || !process.env.FIREBASE_SERVICE_ACCOUNT) return json(503, { error: "not_configured" });
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!allow(ip, Date.now())) return json(429, { error: "too_many" });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "bad_request" });
  }
  const req = checkLineRequest(body, ALLOWED_ORIGINS);
  if (typeof req === "string") return json(400, { error: req });

  try {
    const tokens = await linePost("token", {
      grant_type: "authorization_code",
      code: req.code,
      redirect_uri: req.redirectUri,
      client_id: channelId,
      client_secret: secret,
    });
    if (typeof tokens.id_token !== "string") return json(502, { error: "line_rejected" });
    // LINE checks the signature, audience (our channel) and expiry
    const claims = await linePost("verify", { id_token: tokens.id_token, client_id: channelId });
    if (typeof claims.sub !== "string" || !claims.sub) return json(502, { error: "line_rejected" });

    const auth = await adminAuth();
    const uid = lineUid(claims.sub);
    const profile = lineProfile(claims);
    const existing = await auth.getUser(uid).catch((e: { code?: string }) => {
      if (e.code === "auth/user-not-found") return null;
      throw e;
    });
    if (!existing) await auth.createUser({ uid, ...profile });
    else if (profile.displayName !== existing.displayName || profile.photoURL !== existing.photoURL)
      await auth.updateUser(uid, profile);
    const token = await auth.createCustomToken(uid, { provider: "line" });
    return json(200, { token });
  } catch (error) {
    if (error instanceof Error && error.message === "line_rejected") return json(502, { error: "line_rejected" });
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "TypeError"))
      return json(502, { error: "connection" });
    console.error("line-login failed", error);
    return json(500, { error: "server" });
  }
}
