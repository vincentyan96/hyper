"use client";

import { CircleUserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import { FinishContext, useFinish } from "@/components/ModuleCard";
import Sheet from "@/components/Sheet";
import { ThemeRow, type ThemeText } from "@/components/ThemeSwitch";
import { clearAuthSeen } from "@/lib/auth/config";

export type AccountText = Record<"close" | "account" | "panel" | "signed_in_as" | "signed_out" | "sign_in" | "sign_out" | "sync_working" | "sync_ok" | "sync_failed" | "sign_out_note" | "sign_out_failed" | "privacy", string>;

// The account at the end of the top bar: a small portrait that opens who is signed in, or a way back to
// the sign-in screen for someone who chose "browse first". The light / dark switch is here too, which is
// its only place on a phone, so the button stays when login is not configured.
export default function AccountButton({ text, theme }: { text: AccountText; theme: ThemeText }) {
  const { enabled, user } = useAuth();
  return (
    <Sheet
      id="account"
      title={enabled ? text.panel : theme.title}
      text={{ close: text.close, edit: "" }}
      wrap={(content, close) => <FinishContext.Provider value={close}>{content}</FinishContext.Provider>}
      trigger={(open) => (
        <button type="button" aria-haspopup="dialog" aria-label={enabled ? text.panel : theme.title} title={enabled ? text.panel : theme.title} onClick={open} className="flex size-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink">
          {user?.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.photo} alt="" className="size-6 rounded-full" referrerPolicy="no-referrer" />
          ) : (
            <CircleUserRound size={20} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      )}
    >
      <div className="space-y-5">
        {enabled && <Account text={text} />}
        <ThemeRow text={theme} divided={enabled} />
      </div>
    </Sheet>
  );
}

function Account({ text }: { text: AccountText }) {
  const { ready, user, openGate, load, sync } = useAuth();
  const close = useFinish();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const signOut = async () => {
    setBusy(true);
    setFailed(false);
    try {
      // saved to the cloud first, then cleared from this device
      await (await import("@/lib/sync/cloud")).leave();
      await (await load()).signOut();
      clearAuthSeen();
      close();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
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
            className="h-11 shrink-0 rounded-full border border-rule px-4 text-ink disabled:opacity-50"
          >
            {text.sign_out}
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 text-ink-soft">{text.signed_out}</p>
          <button type="button" onClick={() => {
              close();
              openGate();
            }} className="h-11 shrink-0 rounded-full bg-brand px-4 font-medium text-on-brand">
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
    </div>
  );
}
