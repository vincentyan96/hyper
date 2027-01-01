"use client";

import { type MotionValue, useMotionValueEvent } from "motion/react";
import { useId, useRef } from "react";

import { C, type EclipseFrame, eclipseFrame } from "@/lib/eclipse";

const RAYS = Array.from({ length: 8 }, (_, i) => i * 45);

/** Attributes per part for one frame; used for the first render and for every update after it. */
function parts(f: EclipseFrame) {
  const shadow = { cx: f.shadowX, cy: f.shadowY, r: f.shadowR };
  const rayFrom = f.bodyR + 9 * f.rays - 1.5 * (1 - f.rays);
  return {
    sunGlow: { opacity: f.sunGlow },
    moonGlow: { opacity: f.moonGlow },
    corona: { opacity: f.corona, transform: `rotate(${f.coronaDeg} ${C} ${C})` },
    rays: {
      "stroke-dasharray": `${5 * f.rays} 100`,
      "stroke-dashoffset": -rayFrom,
      opacity: f.rays > 0.02 ? 1 : 0,
    },
    bodyClip: { r: f.bodyR },
    cut: shadow,
    shade: { ...shadow, opacity: f.shadeOpacity },
    body: { r: f.bodyR },
    glowBody: { r: f.bodyR },
    rim: { r: f.bodyR + 0.3, opacity: f.corona },
    arc: {
      r: f.bodyR + 0.3,
      opacity: f.diamond,
      transform: `rotate(${f.diamondDeg - 45} ${C} ${C})`,
    },
    diamond: {
      opacity: f.diamond,
      transform: `translate(${f.diamondX} ${f.diamondY}) rotate(${f.diamondDeg}) scale(${0.6 + 0.4 * f.diamond})`,
    },
  };
}
type Part = keyof ReturnType<typeof parts>;

/** Sun, eclipse and moon as one drawing: a body, and a round shadow sliding across it. */
export default function EclipseSky({ progress }: { progress: MotionValue<number> }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const els = useRef<Partial<Record<Part, SVGElement | null>>>({});
  const first = useRef(parts(eclipseFrame(progress.get()))).current;

  useMotionValueEvent(progress, "change", (p) => {
    const next = parts(eclipseFrame(p));
    for (const key of Object.keys(next) as Part[]) {
      const el = els.current[key];
      if (el) for (const [name, value] of Object.entries(next[key])) el.setAttribute(name, String(value));
    }
  });

  const bind = (key: Part) => {
    const { "stroke-dasharray": strokeDasharray, "stroke-dashoffset": strokeDashoffset, ...rest } = first[key] as Record<string, string | number>;
    return {
      ref: (el: SVGElement | null) => {
        els.current[key] = el;
      },
      ...rest,
      ...(strokeDasharray === undefined ? {} : { strokeDasharray, strokeDashoffset }),
    } as object;
  };
  const url = (name: string) => `url(#${id}${name})`;

  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="eclipse-sky">
      <defs>
        <radialGradient id={`${id}halo`}>
          <stop offset="0.25" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0.22" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}corona`}>
          <stop offset="0.42" stopColor="#ffe9c4" stopOpacity="0.95" />
          <stop offset="0.48" stopColor="#ffcf8c" stopOpacity="0.8" />
          <stop offset="0.62" stopColor="#d99a58" stopOpacity="0.36" />
          <stop offset="1" stopColor="#8a5f3c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}flash`}>
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.16" stopColor="#fff6e6" stopOpacity="0.95" />
          <stop offset="0.42" stopColor="#f7cd93" stopOpacity="0.35" />
          <stop offset="1" stopColor="#e0a868" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}soft`} x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="1.1" />
        </filter>
        <filter id={`${id}wide`} x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <clipPath id={`${id}clip`}>
          <circle cx={C} cy={C} {...bind("bodyClip")} />
        </clipPath>
        <mask id={`${id}lit`} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
          <rect width="100" height="100" fill="#fff" />
          <circle fill="#000" {...bind("cut")} />
        </mask>
      </defs>

      <circle cx={C} cy={C} r="34" fill={url("halo")} {...bind("sunGlow")} />

      <g {...bind("corona")}>
        <circle cx={C} cy={C} r="49" fill={url("corona")} />
      </g>

      <g stroke="#fff" strokeWidth="3.6" strokeLinecap="round" {...bind("rays")}>
        {RAYS.map((deg) => (
          <line key={deg} x1={C} y1={C} x2={C + 48} y2={C} transform={`rotate(${deg} ${C} ${C})`} />
        ))}
      </g>

      {/* moonlight spilling from the lit part only */}
      <g {...bind("moonGlow")}>
        <g filter={url("wide")}>
          <g mask={url("lit")}>
            <circle cx={C} cy={C} fill="#fff" {...bind("glowBody")} />
          </g>
        </g>
      </g>

      <g clipPath={url("clip")}>
        <circle fill="#151414" {...bind("shade")} />
      </g>
      <g mask={url("lit")}>
        <circle cx={C} cy={C} fill="#fff" {...bind("body")} />
      </g>

      <circle cx={C} cy={C} fill="none" stroke="#ffedcf" strokeWidth="1.1" {...bind("rim")} />
      {/* the rim is brightest around the flash */}
      <circle
        cx={C}
        cy={C}
        fill="none"
        stroke="#fff6da"
        strokeWidth="2.2"
        strokeLinecap="round"
        pathLength="360"
        strokeDasharray="90 270"
        filter={url("soft")}
        {...bind("arc")}
      />
      <g {...bind("diamond")}>
        <circle r="13" fill={url("flash")} />
        <ellipse rx="32" ry="0.5" fill="#ffeed6" opacity="0.75" filter={url("soft")} />
        <ellipse rx="0.45" ry="20" fill="#ffeed6" opacity="0.45" filter={url("soft")} />
        <circle r="2.1" fill="#fff" />
      </g>
    </svg>
  );
}
