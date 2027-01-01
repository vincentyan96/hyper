"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { authEnabled, markAuthSeen } from "@/lib/auth/config";
import { hasEntered, isOpenPage, setEntered } from "@/lib/entry";

// Site-wide login state. The Firebase SDK is loaded after the page is up (dynamic import), so
// pages that never touch login do not pay for it on first paint.
export type AuthApi = typeof import("@/lib/auth/firebase");

/** state of the cloud copy (components/CloudSync.tsx) */
export type SyncState = "working" | "ok" | "failed";

export interface AuthUser {
  uid: string;
  name: string;
  email: string;
  photo: string;
}

interface AuthState {
  enabled: boolean;
  /** the saved session has been checked */
  ready: boolean;
  user: AuthUser | null;
  /** the welcome / sign-in screen is showing */
  /** the sign-in service could not be loaded */
  failed: boolean;
  gateOpen: boolean;
  openGate: () => void;
  closeGate: () => void;
  /** just signed in: the main screen plays the mark once, then opens by itself */
  welcome: boolean;
  setWelcome: (on: boolean) => void;
  load: () => Promise<AuthApi>;
  sync: SyncState;
  setSync: (s: SyncState) => void;
}

/** how long to wait for the sign-in service */
const ANSWER_MS = 10_000;
/** time in the background after which the main screen shows again */
const AWAY_MS = 30 * 60_000;

const Ctx = createContext<AuthState | null>(null);

let apiPromise: Promise<AuthApi> | null = null;
const loadApi = () =>
  (apiPromise ??= import("@/lib/auth/firebase").catch((e) => {
    apiPromise = null; // may be asked for again
    throw e;
  }));

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!authEnabled);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [failed, setFailed] = useState(false);
  // the main screen is in the server HTML and stays until it is passed (lib/entry.ts)
  const [passed, setPassed] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const path = usePathname();
  const gateOpen = !passed && !isOpenPage(path);
  const [sync, setSync] = useState<SyncState>("working");

  useEffect(() => {
    if (!authEnabled) return;
    let unsub: (() => void) | undefined;
    let cancelled = false;
    const start = async (api: AuthApi) => {
      const a = api.getAuthClient();
      if (!a || cancelled) return;
      const { onAuthStateChanged } = await import("firebase/auth");
      unsub = onAuthStateChanged(a, (u) => {
        if (u) markAuthSeen();
        setUser(
          u
            ? {
                uid: u.uid,
                name: u.displayName ?? "",
                email: u.email ?? u.providerData.find((p) => p.email)?.email ?? "",
                photo: u.photoURL ?? "",
              }
            : null,
        );
        setReady(true);
      });
    };
    loadApi()
      .then(start)
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  // no answer at all (a very slow connection): offer a way on instead of an empty screen. A late answer still counts.
  useEffect(() => {
    if (ready) return;
    const timer = window.setTimeout(() => setFailed(true), ANSWER_MS);
    return () => window.clearTimeout(timer);
  }, [ready]);

  // coming back to a page already opened: the class on <html> has kept the screen out of sight so far
  useEffect(() => setPassed(hasEntered()), []);

  // nobody is signed in (first visit, signed out, session expired): the main screen, whatever was passed before
  useEffect(() => {
    if (!authEnabled || !ready || user) return;
    setEntered(false);
    setPassed(false);
  }, [ready, user]);

  const openGate = useCallback(() => {
    setEntered(false);
    setPassed(false);
  }, []);
  const closeGate = useCallback(() => {
    setEntered(true);
    setPassed(true);
    setWelcome(false);
  }, []);

  // an app on the home screen is not loaded again when it is brought back: after a while away that counts as a new visit
  useEffect(() => {
    let hidden = 0;
    const onChange = () => {
      if (document.visibilityState === "hidden") hidden = Date.now();
      else if (hidden && Date.now() - hidden > AWAY_MS) openGate();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [openGate]);

  return (
    <Ctx.Provider value={{ enabled: authEnabled, ready, failed, user, gateOpen, openGate, closeGate, welcome, setWelcome, load: loadApi, sync, setSync }}>
      {children}
    </Ctx.Provider>
  );
}
