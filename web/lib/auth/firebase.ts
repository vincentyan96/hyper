// Firebase Authentication on the static site: Google, email sign-in link, and LINE (through the
// /api/line-login function, which turns a LINE login into a Firebase custom token).
// Loaded on demand (AuthProvider) so the Firebase SDK stays out of the first page load.
import { type FirebaseApp, getApps, initializeApp } from "firebase/app";
import {
  type Auth,
  GoogleAuthProvider,
  getAuth,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithCustomToken,
  signInWithEmailLink,
  signInWithPopup,
  signOut as fbSignOut,
} from "firebase/auth";

import { config, LINE_CHANNEL_ID, authEnabled } from "./config";

const EMAIL_KEY = "auth-email";
const LINE_STATE_KEY = "line-state";

let auth: Auth | null = null;
export function getAuthClient(): Auth | null {
  if (!authEnabled || typeof window === "undefined") return null;
  if (!auth) {
    const app: FirebaseApp = getApps()[0] ?? initializeApp(config);
    auth = getAuth(app);
    auth.languageCode = "zh-TW";
  }
  return auth;
}

function store(kind: "local" | "session", key: string, value: string | null): string | null {
  try {
    const s = kind === "local" ? localStorage : sessionStorage;
    if (value === null) return s.getItem(key);
    s.setItem(key, value);
  } catch {
    // storage blocked (private mode): the flow still works, the viewer may be asked again
  }
  return null;
}
function forget(kind: "local" | "session", key: string) {
  try {
    (kind === "local" ? localStorage : sessionStorage).removeItem(key);
  } catch {
    // ignore
  }
}

/** Where the email link and LINE come back to. */
const finishUrl = () => `${window.location.origin}/auth/finish/`;

export async function signInGoogle(): Promise<void> {
  const a = getAuthClient();
  if (!a) throw new Error("auth/disabled");
  await signInWithPopup(a, new GoogleAuthProvider());
}

export async function sendEmailLink(email: string): Promise<void> {
  const a = getAuthClient();
  if (!a) throw new Error("auth/disabled");
  await sendSignInLinkToEmail(a, email, { url: finishUrl(), handleCodeInApp: true });
  store("local", EMAIL_KEY, email);
}

export function isEmailLink(href: string): boolean {
  const a = getAuthClient();
  return a ? isSignInWithEmailLink(a, href) : false;
}

/** Email saved when the link was sent; empty when the link is opened on another device. */
export const savedEmail = () => store("local", EMAIL_KEY, null) ?? "";

export async function finishEmailLink(email: string, href: string): Promise<void> {
  const a = getAuthClient();
  if (!a) throw new Error("auth/disabled");
  await signInWithEmailLink(a, email, href);
  forget("local", EMAIL_KEY);
}

/** Send the viewer to LINE's login page; LINE returns to /auth/finish/ with ?code&state. */
export function startLine(): void {
  const state = crypto.randomUUID();
  store("session", LINE_STATE_KEY, state);
  const q = new URLSearchParams({
    response_type: "code",
    client_id: LINE_CHANNEL_ID,
    redirect_uri: finishUrl(),
    state,
    scope: "profile openid",
  });
  window.location.assign(`https://access.line.me/oauth2/v2.1/authorize?${q}`);
}

/** Exchange LINE's code for a Firebase custom token on the server, then sign in with it. */
export async function finishLine(code: string, state: string): Promise<void> {
  const a = getAuthClient();
  if (!a) throw new Error("auth/disabled");
  const expected = store("session", LINE_STATE_KEY, null);
  forget("session", LINE_STATE_KEY);
  if (!expected || expected !== state) throw new Error("line/state");
  const res = await fetch("/api/line-login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, redirect_uri: finishUrl() }),
  });
  const body = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
  if (!res.ok || !body.token) throw new Error(`line/${body.error ?? "server"}`);
  await signInWithCustomToken(a, body.token);
}

export async function signOut(): Promise<void> {
  const a = getAuthClient();
  if (a) await fbSignOut(a);
}

/** Map a Firebase or LINE error to a copy key suffix (auth_err_*). */
export function errorKey(e: unknown): string {
  const code = (e as { code?: string; message?: string })?.code ?? (e as Error)?.message ?? "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "cancelled";
  if (code === "auth/popup-blocked") return "popup";
  if (code === "auth/invalid-email" || code === "auth/missing-email") return "email";
  if (code === "auth/invalid-action-code" || code === "auth/expired-action-code") return "link";
  if (code === "auth/network-request-failed" || code === "line/connection") return "network";
  if (code === "auth/too-many-requests" || code === "line/too_many") return "busy";
  if (code.startsWith("line/")) return "line";
  return "generic";
}
