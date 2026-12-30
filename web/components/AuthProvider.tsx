"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { authEnabled, authSeen, markAuthSeen } from "@/lib/auth/config";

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
  gateOpen: boolean;
  openGate: () => void;
  closeGate: () => void;
  load: () => Promise<AuthApi>;
  sync: SyncState;
  setSync: (s: SyncState) => void;
}

const Ctx = createContext<AuthState | null>(null);

let apiPromise: Promise<AuthApi> | null = null;
const loadApi = () => (apiPromise ??= import("@/lib/auth/firebase"));

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!authEnabled);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [gateAsked, setGateOpen] = useState(false);
  // pages meant to be read before signing in
  const free = /^\/(intro|privacy)\//.test(`${usePathname()}/`);
  const gateOpen = gateAsked && !free;
  const [sync, setSync] = useState<SyncState>("working");

  useEffect(() => {
    if (!authEnabled) return;
    let unsub: (() => void) | undefined;
    let cancelled = false;
    loadApi().then(async (api) => {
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
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  // first visit: offer sign-in once the session check says nobody is signed in
  // (/auth/finish handles its own flow)
  useEffect(() => {
    if (!ready || user || !authEnabled) return;
    if (window.location.pathname.startsWith("/auth/")) return;
    if (!authSeen()) setGateOpen(true);
  }, [ready, user]);

  useEffect(() => {
    if (user) setGateOpen(false);
  }, [user]);

  const openGate = useCallback(() => setGateOpen(true), []);
  const closeGate = useCallback(() => setGateOpen(false), []);

  return (
    <Ctx.Provider value={{ enabled: authEnabled, ready, user, gateOpen, openGate, closeGate, load: loadApi, sync, setSync }}>
      {children}
    </Ctx.Provider>
  );
}
