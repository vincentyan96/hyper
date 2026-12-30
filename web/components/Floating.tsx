"use client";

import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

const GAP = 8;
const EDGE = 12;

/**
 * A popover panel rendered into <body> (or the sheet it is opened from) with fixed positioning, so card overflow and blur layers
 * cannot clip it. It sits under the anchor (or above it when there is more room there) and is
 * clamped inside the viewport.
 */
export default function Floating({
  anchor,
  panel,
  width,
  align = "left",
  id,
  className,
  children,
}: {
  anchor: React.RefObject<HTMLElement | null>;
  panel: React.RefObject<HTMLDivElement | null>;
  /** preferred width in px; shrinks to fit narrow screens */
  width: number;
  align?: "left" | "right";
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [style, setStyle] = useState<React.CSSProperties>({
    position: "fixed",
    visibility: "hidden",
  });

  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      if (!a) return;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const w = Math.min(width, vw - EDGE * 2);
      const preferred = align === "right" ? a.right - w : a.left;
      const left = Math.max(EDGE, Math.min(preferred, vw - w - EDGE));
      const below = vh - a.bottom - GAP - EDGE;
      const above = a.top - GAP - EDGE;
      const h = panel.current?.scrollHeight ?? 0;
      const down = h <= below || below >= above;
      setStyle({
        position: "fixed",
        left,
        width: w,
        maxHeight: Math.max(down ? below : above, 120),
        ...(down
          ? { top: a.bottom + GAP }
          : { bottom: vh - a.top + GAP }),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, panel, width, align]);

  // inside an open sheet (Sheet.tsx) the panel has to be part of it: <dialog> lies above the whole page
  return createPortal(
    <div
      ref={panel}
      id={id}
      role="note"
      style={style}
      // React bubbles portal events through the component tree; keep taps in the panel from
      // toggling or dragging the card that holds the anchor.
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`pop-in z-50 overflow-y-auto ${className ?? ""}`}
    >
      {children}
    </div>,
    anchor.current?.closest("dialog") ?? document.body,
  );
}
