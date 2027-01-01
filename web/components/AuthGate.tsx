"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import LogoParticles from "@/components/LogoParticles";
import { lineEnabled, markAuthSeen } from "@/lib/auth/config";

// Welcome screen with sign-in / sign-up, shown under the splash on a first visit (AuthProvider
// decides when). Every method creates the account on first use, so there is no separate sign-up form.
// "Browse first" closes it for good on this device; the 客製化 page can open it again.
export type AuthGateText = Record<
  | "title"
  | "lead"
  | "google"
  | "line"
  | "or"
  | "email_label"
  | "email_placeholder"
  | "email_send"
  | "email_sent"
  | "privacy"
  | "skip"
  | "skip_hint",
  string
> & { errors: Record<string, string> };

type Busy = "" | "google" | "line" | "email";

export default function AuthGate({ text }: { text: AuthGateText }) {
  const { gateOpen, closeGate, load } = useAuth();
  const [busy, setBusy] = useState<Busy>("");
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!gateOpen) return;
    dialog.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [gateOpen]);

  if (!gateOpen) return null;

  const fail = async (e: unknown) => {
    const api = await load();
    setError(text.errors[api.errorKey(e)] ?? text.errors.generic);
    setBusy("");
  };

  const google = async () => {
    setError("");
    setBusy("google");
    try {
      await (await load()).signInGoogle();
      setBusy("");
    } catch (e) {
      await fail(e);
    }
  };

  const line = async () => {
    setError("");
    setBusy("line");
    try {
      (await load()).startLine(); // leaves the page
    } catch (e) {
      await fail(e);
    }
  };

  const sendLink = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const v = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
      setError(text.errors.email);
      return;
    }
    setError("");
    setBusy("email");
    try {
      await (await load()).sendEmailLink(v);
      setSentTo(v);
      setBusy("");
    } catch (e) {
      await fail(e);
    }
  };

  const skip = () => {
    markAuthSeen();
    closeGate();
  };

  const button =
    "flex h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-medium transition-opacity disabled:opacity-50";

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-title"
      tabIndex={-1}
      onKeyDown={(e) => e.key === "Escape" && skip()}
      data-theme="dark"
      className="night fixed inset-0 z-[45] overflow-y-auto outline-none"
    >
      <div className="mx-auto grid min-h-dvh max-w-sm content-center px-5 pb-8 pt-[max(1rem,env(safe-area-inset-top))] lg:max-w-[72rem] lg:grid-cols-[1.35fr_1fr] lg:items-center lg:gap-16 lg:px-10">
      <LogoParticles className="h-[clamp(180px,33dvh,340px)] lg:h-[min(72dvh,40rem)]" />
      <div className="relative">
        <h1 id="auth-title" className="text-center text-[28px] font-semibold tracking-tight text-ink">
          {text.title}
        </h1>
        <p className="mt-2 text-center text-sm text-muted">{text.lead}</p>

        <div className="mt-6 space-y-3">
          <button type="button" onClick={google} disabled={busy !== ""} className={`${button} border border-white/15 bg-white/[0.08] text-ink backdrop-blur-md`}>
            <GoogleIcon />
            {text.google}
          </button>
          {lineEnabled && (
            <button type="button" onClick={line} disabled={busy !== ""} className={`${button} bg-[#06C755] text-white`}>
              <LineIcon />
              {text.line}
            </button>
          )}
        </div>

        <div className="my-5 flex items-center gap-3 text-[13px] text-muted" aria-hidden="true">
          <span className="h-px flex-1 bg-rule" />
          {text.or}
          <span className="h-px flex-1 bg-rule" />
        </div>

        {sentTo ? (
          <p role="status" className="rounded-xl bg-surface p-4 text-sm text-ink">
            {text.email_sent.replace("{email}", sentTo)}
          </p>
        ) : (
          <form onSubmit={sendLink} className="space-y-3" noValidate>
            <label htmlFor="auth-email" className="block text-[13px] text-muted">
              {text.email_label}
            </label>
            <input
              id="auth-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={text.email_placeholder}
              className="h-12 w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 text-base backdrop-blur-md text-ink placeholder:text-muted"
            />
            <button type="submit" disabled={busy !== ""} className={`${button} bg-accent text-on-brand`}>
              {text.email_send}
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="mt-4 text-center text-sm text-poor">
            {error}
          </p>
        )}

        <button type="button" onClick={skip} className="mt-5 block h-11 w-full text-center text-base text-accent">
          {text.skip}
        </button>
        <p className="text-center text-[13px] text-muted">{text.skip_hint}</p>
        <Link href="/privacy/" onClick={closeGate} className="mt-1 flex min-h-11 items-center justify-center text-[13px] text-muted underline underline-offset-4">
          {text.privacy}
        </Link>
      </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function LineIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.6 7.2 8.4 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.5s6-3.5 8.2-6C21.7 14.2 22 12.6 22 11c0-4.4-4.5-8-10-8zM8.1 13.4H6.2c-.3 0-.5-.2-.5-.5V9.1c0-.3.2-.5.5-.5s.5.2.5.5v3.3h1.4c.3 0 .5.2.5.5s-.2.5-.5.5zm2 -.5c0 .3-.2.5-.5.5s-.5-.2-.5-.5V9.1c0-.3.2-.5.5-.5s.5.2.5.5v3.8zm4.6 0c0 .2-.1.4-.3.5h-.2c-.2 0-.3-.1-.4-.2l-2-2.6v2.3c0 .3-.2.5-.5.5s-.5-.2-.5-.5V9.1c0-.2.1-.4.3-.5h.2c.2 0 .3.1.4.2l2 2.6V9.1c0-.3.2-.5.5-.5s.5.2.5.5v3.8zm3.1-2.4c.3 0 .5.2.5.5s-.2.5-.5.5h-1.4v.9h1.4c.3 0 .5.2.5.5s-.2.5-.5.5h-1.9c-.3 0-.5-.2-.5-.5V9.1c0-.3.2-.5.5-.5h1.9c.3 0 .5.2.5.5s-.2.5-.5.5h-1.4v.9h1.4z"
      />
    </svg>
  );
}
