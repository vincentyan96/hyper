"use client";

import { animate, cubicBezier, type MotionValue, useMotionValueEvent, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { darkness, eclipseFrame, nearest, rubberBand, SWITCH_W, THUMB_H, THUMB_W, TRACK_W, trackInLens } from "@/lib/eclipse";

import EclipseSky from "./EclipseSky";
import "./eclipse.css";

/** About a second, in and out, running about 3% past the end before it settles */
export const SWITCH_S = 1.05;
export const SWITCH_EASE = cubicBezier(0.56, 0, 0.3, 1.27);
const DRAG_START_PX = 4;

type Drag = { id: number; x: number; from: number; travel: number; moved: boolean };

/**
 * Light / dark switch. `progress` (0 light, 0.5 eclipse, 1 dark) belongs to the caller and is the only
 * source of what is drawn; tapping, dragging and the arrow keys just move it.
 */
export default function EclipseToggle({
  progress,
  label,
  trackHeight,
  onSettle,
}: {
  progress: MotionValue<number>;
  label: string;
  /** px; everything else is in proportion to it */
  trackHeight: number;
  /** the side chosen by a tap, a drag or a key */
  onSettle?: (dark: boolean) => void;
}) {
  const reduce = useReducedMotion();
  const root = useRef<HTMLButtonElement>(null);
  const band = useRef<SVGPathElement>(null);
  const drag = useRef<Drag | null>(null);
  const skipClick = useRef(false);
  const running = useRef<{ stop: () => void; to: 0 | 1 } | null>(null);
  const [dark, setDark] = useState(progress.get() >= 0.5);

  const paint = (p: number) => {
    root.current?.style.setProperty("--p", p.toFixed(4));
    root.current?.style.setProperty("--night", darkness(p).toFixed(4));
    root.current?.style.setProperty("--gold", eclipseFrame(p).corona.toFixed(4));
    band.current?.setAttribute("d", trackInLens(p));
  };
  useMotionValueEvent(progress, "change", (p) => {
    paint(p);
    if (!running.current || !progress.isAnimating()) setDark(nearest(p) === 1);
  });
  useEffect(() => () => running.current?.stop(), []);

  const halt = () => {
    running.current?.stop();
    running.current = null;
  };

  const go = (to: 0 | 1, released = false) => {
    halt();
    setDark(to === 1);
    onSettle?.(to === 1);
    if (reduce) {
      progress.set(to);
      return;
    }
    const left = Math.abs(to - progress.get());
    const controls = animate(
      progress,
      to,
      released
        ? { type: "spring", stiffness: 150, damping: 18, velocity: progress.getVelocity() }
        : { duration: SWITCH_S * Math.max(0.45, Math.sqrt(left)), ease: SWITCH_EASE },
    );
    const run = { stop: () => controls.stop(), to };
    running.current = run;
    controls.then(() => {
      if (running.current === run) running.current = null;
    });
  };

  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) return;
    // a mouse released over the switch still sends a click after this; a cancelled touch does not
    skipClick.current = true;
    setTimeout(() => (skipClick.current = false), 0);
    go(nearest(progress.get()), true);
  };

  return (
    <button
      ref={root}
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={label}
      className="eclipse-toggle"
      style={
        {
          fontSize: trackHeight,
          "--w": `${SWITCH_W}em`,
          "--track": `${TRACK_W}em`,
          "--thumb": `${THUMB_W}em`,
          "--tall": `${THUMB_H}em`,
          "--p": progress.get(),
          "--night": darkness(progress.get()),
          "--gold": eclipseFrame(progress.get()).corona,
        } as React.CSSProperties
      }
      onClick={() => {
        if (skipClick.current) return;
        // mid-way, turn back from where it was heading
        go(((progress.isAnimating() ? running.current?.to : undefined) ?? nearest(progress.get())) === 1 ? 0 : 1);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          go(e.key === "ArrowRight" ? 1 : 0);
        }
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        const el = e.currentTarget;
        const thumb = el.querySelector<HTMLElement>(".eclipse-thumb")!;
        drag.current = { id: e.pointerId, x: e.clientX, from: progress.get(), travel: el.offsetWidth - thumb.offsetWidth, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        if (!d.moved) {
          if (Math.abs(e.clientX - d.x) < DRAG_START_PX) return;
          // take hold where the slider is now, so it does not jump
          d.moved = true;
          d.x = e.clientX;
          d.from = progress.get();
          halt();
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        progress.set(rubberBand(d.from + (e.clientX - d.x) / d.travel));
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <span className="eclipse-track" aria-hidden="true" />
      <span className="eclipse-word eclipse-word-light" aria-hidden="true">
        <span>Light</span>
      </span>
      <span className="eclipse-word eclipse-word-dark" aria-hidden="true">
        <span>Dark</span>
      </span>
      <span className="eclipse-thumb" aria-hidden="true">
        <svg viewBox={`0 0 ${THUMB_W * 100} ${THUMB_H * 100}`} className="eclipse-band">
          <path ref={band} d={trackInLens(progress.get())} />
        </svg>
        <EclipseSky progress={progress} />
      </span>
    </button>
  );
}
