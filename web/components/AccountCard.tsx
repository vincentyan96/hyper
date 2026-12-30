"use client";

import Link from "next/link";
import { useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import GlassCard from "@/components/GlassCard";
import { clearAuthSeen } from "@/lib/auth/config";

// Login status on the 客製化 page: who is signed in and a sign-out button, or a way back to the
// sign-in screen for someone who chose "browse first". Hidden when login is not configured.
type Text = Record<"account" | "signed_in_as" | "signed_out" | "sign_in" | "sign_out" | "sync_working" | "sync_ok" | "sync_failed" | "sign_out_note" | "sign_out_failed" | "privacy", string>;

export default function AccountCard({ text }: { text: Text }) {
  const { enabled, ready, user, openGate, load, sync } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!enabled) return null;

  const signOut = async () => {
    setBusy(true);
    setFailed(false);
    try {
      // saved to the cloud first, then cleared from this device
      await (await import("@/lib/sync/cloud")).leave();
      await (await load()).signOut();
      clearAuthSeen();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassCard aria-labelledby="account-title" className="space-y-3">
      <h2 id="account-title" className="text-lg font-semibold text-ink">
        {text.account}
      </h2>
      {!ready ? (
        <p className="h-11" aria-hidden="true" />
      ) : user ? (
        <div className="flex items-center gap-3">
          {user.photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.photo} alt="" className="h-10 w-10 shrink-0 rounded-full" referrerPolicy="no-referrer" />
          )}
          <p className="min-w-0 flex-1 text-ink">
            <span className="block truncate">{text.signed_in_as.replace("{name}", user.name || user.email)}</span>
            <span aria-live="polite" className="block text-xs text-muted">{text[`sync_${sync}`]}</span>
          </p>
          <button
            type="button"
            onClick={signOut}
            disabled={busy}
            className="h-11 shrink-0 rounded-xl border border-rule px-4 text-ink disabled:opacity-50"
          >
            {text.sign_out}
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 text-ink-soft">{text.signed_out}</p>
          <button type="button" onClick={openGate} className="h-11 shrink-0 rounded-xl bg-accent px-4 font-medium text-white">
            {text.sign_in}
          </button>
        </div>
      )}
      <p role={failed ? "alert" : undefined} className="text-xs leading-relaxed text-muted">
        {failed ? text.sign_out_failed : user ? text.sign_out_note : null}{" "}
        <Link href="/privacy/" className="underline underline-offset-4">
          {text.privacy}
        </Link>
      </p>
    </GlassCard>
  );
}
