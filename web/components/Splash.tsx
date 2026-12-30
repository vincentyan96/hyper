"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import HyMark from "@/components/HyMark";
import { TO_INTRO_CLASS } from "@/lib/firstVisit";
import { SPLASH_SEEN_KEY } from "@/lib/splash";

// Splash animation shown once per browser session when the site is opened.
// The overlay is in the server HTML so the page never flashes before it; an
// inline script in <head> adds "splash-seen" to <html> to hide it on later
// page loads in the same session (see layout.tsx and globals.css).
// The introduction page opens without it: there it plays on the way into the site (開始使用), and the
// sign-in screen follows underneath.

// Timing and layout follow the original 450x818 animation (frames measured), minus the arrow:
// logo alone, one tagline letter every LETTER_MS, hold, tagline fades, logo alone, overlay fades.
const TYPE_DELAY_MS = 270;
const LETTER_MS = 80;
const HOLD_MS = 380;
const TOTAL_MS = 2630;
const REDUCED_MOTION_MS = 1000;
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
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

export default function Splash({ alt, tagline }: { alt: string; tagline: string }) {
  const [phase, setPhase] = useState<Phase>("showing");
  const letters = [...tagline];
  const waiting = usePathname().startsWith("/intro");

  useEffect(() => {
    // not shown here, or this page is only on its way to the introduction: it has yet to play
    if (waiting || document.documentElement.classList.contains(TO_INTRO_CLASS)) return;
    if (document.documentElement.classList.contains(SPLASH_SEEN_KEY)) {
      setPhase("done");
      return;
    }
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    markSeen();
    const timer = window.setTimeout(
      () => setPhase(fadeIfShowing),
      reduce ? REDUCED_MOTION_MS : TOTAL_MS,
    );
    return () => window.clearTimeout(timer);
  }, [waiting]);

  useEffect(() => {
    if (phase !== "fading") return;
    const timer = window.setTimeout(() => {
      document.documentElement.classList.add(SPLASH_SEEN_KEY);
      setPhase("done");
    }, FADE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === "done" || waiting) return null;

  const skip = () => setPhase(fadeIfShowing);
  return (
    <div
      id="splash"
      role="img"
      aria-label={alt}
      onClick={skip}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-paper text-ink transition-opacity ease-out ${phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100"}`}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      {/* stage with the original's aspect ratio; positions in % and font sizes in cqw of its width */}
      <div
        className="relative aspect-[450/818] w-[min(100vw,450px,calc(100dvh*450/818))]"
        style={{ containerType: "inline-size", fontFamily: FONT }}
      >
        <HyMark className="absolute left-1/2 top-[29.7%] aspect-[342/402] h-[24%] w-auto -translate-x-1/2" />
        <p
          aria-hidden="true"
          className="splash-tagline absolute inset-x-0 text-center leading-none"
          style={{
            top: "calc(88.75% - 0.13em)",
            fontSize: "4.04cqw",
            letterSpacing: "0.29em",
            animationDelay: `${TYPE_DELAY_MS + (letters.length - 1) * LETTER_MS + HOLD_MS}ms`,
          }}
        >
          {letters.map((ch, i) => (
            <span
              key={i}
              className="splash-letter whitespace-pre"
              style={{ animationDelay: `${TYPE_DELAY_MS + i * LETTER_MS}ms` }}
            >
              {ch}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}
