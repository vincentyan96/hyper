"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import LogoParticles from "@/components/LogoParticles";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { authSeen, lineEnabled } from "@/lib/auth/config";
import { externalUrl, installWay } from "@/lib/install";

// The main screen, in front of the site at every visit (lib/entry.ts): the mark gathers out of
// particles, and below it the way in. Someone signed in gets one button; everyone else signs in here,
// and there is no way round it. Every method creates the account on first use, so there is no separate
// sign-up form. It is part of the server HTML, so the page behind never shows first.
export type MainScreenText = Record<
  | "site"
  | "dark_mode"
  | "tagline"
  | "enter"
  | "welcome"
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
  | "failed"
  | "retry"
  | "in_app"
  | "open",
  string
> & { errors: Record<string, string> };

/** the screen opens up and lets the site through */
const LEAVE_MS = 800;

type Busy = "" | "google" | "line" | "email";

export default function MainScreen({ text }: { text: MainScreenText }) {
  const { enabled, ready, failed, user, gateOpen, closeGate, welcome, setWelcome, load } = useAuth();
  const [busy, setBusy] = useState<Busy>("");
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);
  // inside another app's browser Google refuses to sign in: offer the phone's own browser
  const [inApp, setInApp] = useState<"" | "line" | "other">("");
  const screen = useRef<HTMLDivElement>(null);
  const signingIn = useRef(false);
  const [play, setPlay] = useState(0);

  // the page behind can be neither scrolled nor reached with the keyboard
  useEffect(() => {
    const el = screen.current;
    if (!gateOpen || !el) return;
    setLeaving(false);
    el.focus({ preventScroll: true });
    const behind = [...(el.parentElement?.children ?? [])].filter((x): x is HTMLElement => x instanceof HTMLElement && x !== el && !x.inert);
    behind.forEach((x) => (x.inert = true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      behind.forEach((x) => (x.inert = false));
      document.body.style.overflow = prev;
    };
  }, [gateOpen]);

  useEffect(() => {
    const ua = navigator.userAgent;
    if (installWay(ua, { standalone: false, canPrompt: false, touchPoints: navigator.maxTouchPoints }) === "in-app") setInApp(/\bLine\//.test(ua) ? "line" : "other");
  }, []);

  const enter = useCallback(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return closeGate();
    setLeaving(true);
    window.setTimeout(closeGate, LEAVE_MS);
  }, [closeGate]);

  // signed in on this screen: the mark forms once more as a welcome, and then the way is open (onGathered)
  useEffect(() => {
    if (!user || !signingIn.current) return;
    signingIn.current = false;
    setWelcome(true);
    setPlay((n) => n + 1);
  }, [user, setWelcome]);

  if (!gateOpen) return null;

  const fail = async (e: unknown) => {
    signingIn.current = false;
    const key = await load().then(
      (api) => api.errorKey(e),
      () => "network",
    );
    setError(text.errors[key] ?? text.errors.generic);
    setBusy("");
  };

  const google = async () => {
    setError("");
    setBusy("google");
    signingIn.current = true;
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

  // known on this device, but the sign-in service cannot be reached (offline): let them in
  const known = failed && authSeen();
  const mayEnter = !enabled || Boolean(user) || known;
  const askSignIn = enabled && ready && !user;

  const button =
    "flex h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-medium transition-opacity disabled:opacity-50";

  return (
    <div
      ref={screen}
      id="main-screen"
      role="dialog"
      aria-modal="true"
      aria-labelledby="main-screen-title"
      tabIndex={-1}
      className={`main-screen fixed inset-0 z-[55] overflow-y-auto outline-none ${leaving ? "main-screen-leaving pointer-events-none" : ""}`}
    >
      {/* light or dark can be chosen before signing in; on the right, as on the site */}
      <div className="absolute right-5 top-[max(0.75rem,env(safe-area-inset-top))] z-10 sm:right-8 sm:top-6">
        <ThemeSwitch label={text.dark_mode} trackHeight={28} />
      </div>
      <div className={`mx-auto grid min-h-dvh max-w-sm content-center px-5 pb-8 pt-[max(1rem,env(safe-area-inset-top))] ${askSignIn ? "lg:max-w-[72rem] lg:grid-cols-[1.35fr_1fr] lg:items-center lg:gap-16 lg:px-10" : ""}`}>
      <LogoParticles
        play={play}
        leaving={leaving}
        onGathered={() => welcome && user && !leaving && enter()}
        className={askSignIn ? "mt-10 h-[clamp(190px,34dvh,360px)] lg:mt-0 lg:h-[min(72dvh,40rem)]" : "h-[clamp(240px,48dvh,480px)]"} />
      {!askSignIn ? (
        <div className="relative text-center">
          <h1 id="main-screen-title" className="text-[34px] font-semibold tracking-tight text-ink">
            {text.site}
          </h1>
          <p className="mt-1 pl-[0.32em] text-[13px] tracking-[0.32em] text-muted">{text.tagline}</p>
          {/* room is kept, so nothing moves when the button arrives */}
          <div className="mx-auto mt-10 min-h-24 max-w-72">
            {mayEnter ? (
              <>
                <button type="button" onClick={enter} className={`${button} pop-in !rounded-full bg-button text-on-button`}>
                  {text.enter}
                </button>
                {user && <p className="mt-3 truncate text-[13px] text-muted">{text.welcome.replace("{name}", user.name || user.email)}</p>}
              </>
            ) : failed ? (
              <>
                <p role="alert" className="text-sm text-ink-soft">{text.failed}</p>
                <button type="button" onClick={() => window.location.reload()} className={`${button} mt-4 !rounded-full bg-button text-on-button`}>
                  {text.retry}
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : (
      <div className="relative">
        <h1 id="main-screen-title" className="text-center text-[28px] font-semibold tracking-tight text-ink">
          {text.title}
        </h1>
        <p className="mt-2 text-center text-sm text-muted">{text.lead}</p>

        {inApp && (
          <div className="mt-5 space-y-3 rounded-xl border border-ink/15 bg-surface/70 p-4 text-sm text-ink-soft">
            <p>{text.in_app}</p>
            {inApp === "line" && (
              <a href={externalUrl(window.location.href)} className="inline-flex min-h-11 items-center font-semibold text-accent">
                {text.open}
              </a>
            )}
          </div>
        )}

        <div className="mt-6 space-y-3">
          <button type="button" onClick={google} disabled={busy !== ""} className={`${button} border border-ink/15 bg-surface/70 text-ink backdrop-blur-md`}>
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
              className="h-12 w-full rounded-xl border border-ink/15 bg-surface/70 px-3 text-base backdrop-blur-md text-ink placeholder:text-muted"
            />
            <button type="submit" disabled={busy !== ""} className={`${button} bg-button text-on-button`}>
              {text.email_send}
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="mt-4 text-center text-sm text-poor">
            {error}
          </p>
        )}

        <Link href="/privacy/" className="mt-4 flex min-h-11 items-center justify-center text-[13px] text-muted underline underline-offset-4">
          {text.privacy}
        </Link>
      </div>
      )}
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
