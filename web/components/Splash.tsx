"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Splash animation shown once per browser session when the site is opened.
// The overlay is in the server HTML so the page never flashes before it; an
// inline script in <head> adds "splash-seen" to <html> to hide it on later
// page loads in the same session (see layout.tsx and globals.css).

export const SPLASH_SEEN_KEY = "splash-seen";
const ANIMATION_MS = 2630; // length of /splash/hy.webp
const REDUCED_MOTION_MS = 1000;
const FADE_MS = 400;
// if the image never loads, do not keep the overlay up longer than this
const MAX_WAIT_MS = 5000;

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

export default function Splash({ alt, skipLabel }: { alt: string; skipLabel: string }) {
  const [phase, setPhase] = useState<Phase>("showing");
  const [reducedMotion, setReducedMotion] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const started = useRef(false);

  // the animation plays from when the image has loaded, so time it from there
  const startTimer = useCallback((reduce: boolean) => {
    if (started.current) return;
    started.current = true;
    window.setTimeout(() => setPhase(fadeIfShowing), reduce ? REDUCED_MOTION_MS : ANIMATION_MS);
  }, []);

  useEffect(() => {
    if (document.documentElement.classList.contains(SPLASH_SEEN_KEY)) {
      setPhase("done");
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReducedMotion(reduce);
    markSeen();
    if (reduce || imgRef.current?.complete) startTimer(reduce);
    const fallback = window.setTimeout(() => setPhase(fadeIfShowing), MAX_WAIT_MS);
    return () => window.clearTimeout(fallback);
  }, [startTimer]);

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
      onClick={skip}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-white transition-opacity ease-out ${phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100"}`}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- static export, no image optimizer */}
      <img
        ref={imgRef}
        onLoad={() => startTimer(reducedMotion)}
        src={reducedMotion ? "/splash/hy-still.webp" : "/splash/hy.webp"}
        alt={alt}
        width={450}
        height={818}
        fetchPriority="high"
        className="h-auto max-h-dvh w-full max-w-[450px] object-contain"
      />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          skip();
        }}
        className="absolute right-4 top-4 rounded-full px-4 py-2 text-sm font-medium text-gray-600 ring-1 ring-gray-300 hover:bg-gray-50"
        style={{ marginTop: "env(safe-area-inset-top)" }}
      >
        {skipLabel}
      </button>
    </div>
  );
}
