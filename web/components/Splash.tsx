"use client";

import { useEffect, useState } from "react";

import HyMark from "@/components/HyMark";
import { SPLASH_SEEN_KEY } from "@/lib/splash";

// Splash animation shown once per browser session when the site is opened.
// The overlay is in the server HTML so the page never flashes before it; an
// inline script in <head> adds "splash-seen" to <html> to hide it on later
// page loads in the same session (see layout.tsx and globals.css).

// The tagline is typed one letter every LETTER_MS after TYPE_DELAY_MS, then held for HOLD_MS.
const TYPE_DELAY_MS = 300;
const LETTER_MS = 110;
const HOLD_MS = 700;
const REDUCED_MOTION_MS = 1000;
const FADE_MS = 400;

type Phase = "showing" | "fading" | "done";

// timers can fire after the splash already faded; only move forward from "showing"
const fadeIfShowing = (p: Phase): Phase => (p === "showing" ? "fading" : p);

function markSeen() {
  try {
    sessionStorage.setItem(SPLASH_SEEN_KEY, "1");
  } catch {
    // storage can be blocked (private mode); the splash then shows on each load
  }
}

export default function Splash({ alt, brand, tagline }: { alt: string; brand: string; tagline: string }) {
  const [phase, setPhase] = useState<Phase>("showing");
  const letters = [...tagline];

  useEffect(() => {
    if (document.documentElement.classList.contains(SPLASH_SEEN_KEY)) {
      setPhase("done");
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    markSeen();
    const total = reduce ? REDUCED_MOTION_MS : TYPE_DELAY_MS + letters.length * LETTER_MS + HOLD_MS;
    const timer = window.setTimeout(() => setPhase(fadeIfShowing), total);
    return () => window.clearTimeout(timer);
  }, [letters.length]);

  useEffect(() => {
    if (phase !== "fading") return;
    const timer = window.setTimeout(() => setPhase("done"), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === "done") return null;

  const skip = () => setPhase(fadeIfShowing);
  return (
    <div
      id="splash"
      role="img"
      aria-label={alt}
      onClick={skip}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-white text-[#111] transition-opacity ease-out ${phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100"}`}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      <div className="flex -translate-y-[6vh] flex-col items-center">
        <HyMark className="h-auto w-[min(56vw,240px)]" />
        <p className="mt-[0.6em] text-[clamp(20px,6vw,28px)] tracking-[0.04em]">{brand}</p>
      </div>
      <p className="absolute bottom-[22vh] flex text-[clamp(12px,3.4vw,15px)] font-medium tracking-[0.42em]" aria-hidden="true">
        {letters.map((ch, i) => (
          <span key={i} className="splash-letter whitespace-pre" style={{ animationDelay: `${TYPE_DELAY_MS + i * LETTER_MS}ms` }}>
            {ch}
          </span>
        ))}
      </p>
    </div>
  );
}
