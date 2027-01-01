"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import GlassCard from "@/components/GlassCard";

// Finishes a sign-in that left the site: the email link (?apiKey&oobCode…) or LINE (?code&state,
// or ?error when the viewer cancelled on LINE). Goes to the home page when done.
type Text = Record<"finishing" | "done" | "confirm_email" | "confirm" | "email_placeholder" | "back_home" | "nothing", string> & {
  errors: Record<string, string>;
};

type Step = "working" | "ask_email" | "done" | "error" | "nothing";

export default function AuthFinish({ text }: { text: Text }) {
  const { enabled, load, closeGate } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState<Step>("working");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const started = useRef(false);

  const fail = async (e: unknown) => {
    const api = await load();
    setError(text.errors[api.errorKey(e)] ?? text.errors.generic);
    setStep("error");
  };

  const done = () => {
    setStep("done");
    closeGate(); // just signed in: straight on to the home page
    window.setTimeout(() => router.replace("/"), 800);
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!enabled) {
      setStep("nothing");
      return;
    }
    const href = window.location.href;
    const q = new URLSearchParams(window.location.search);
    (async () => {
      const api = await load();
      try {
        if (q.get("error")) throw new Error(q.get("error") === "access_denied" ? "auth/popup-closed-by-user" : "line/denied");
        const code = q.get("code");
        const state = q.get("state");
        if (code && state) {
          await api.finishLine(code, state);
          return done();
        }
        if (api.isEmailLink(href)) {
          const saved = api.savedEmail();
          if (!saved) return setStep("ask_email"); // link opened on another device or browser
          await api.finishEmailLink(saved, href);
          return done();
        }
        setStep("nothing");
      } catch (e) {
        await fail(e);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirm = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setStep("working");
    try {
      await (await load()).finishEmailLink(email.trim(), window.location.href);
      done();
    } catch (e) {
      await fail(e);
    }
  };

  return (
    <GlassCard className="mx-auto max-w-sm space-y-4 text-center">
      {step === "working" && <p role="status" className="text-ink">{text.finishing}</p>}
      {step === "done" && <p role="status" className="text-ink">{text.done}</p>}
      {step === "nothing" && <p className="text-ink-soft">{text.nothing}</p>}
      {step === "error" && (
        <p role="alert" className="text-poor">
          {error}
        </p>
      )}
      {step === "ask_email" && (
        <form onSubmit={confirm} className="space-y-3 text-left">
          <label htmlFor="auth-confirm-email" className="block text-sm text-ink">
            {text.confirm_email}
          </label>
          <input
            id="auth-confirm-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={text.email_placeholder}
            className="h-12 w-full rounded-xl border border-rule bg-surface px-3 text-base text-ink placeholder:text-muted"
          />
          <button type="submit" className="h-12 w-full rounded-xl bg-accent text-base font-medium text-on-brand">
            {text.confirm}
          </button>
        </form>
      )}
      {(step === "error" || step === "nothing") && (
        <Link href="/" className="inline-block text-accent">
          {text.back_home}
        </Link>
      )}
    </GlassCard>
  );
}
