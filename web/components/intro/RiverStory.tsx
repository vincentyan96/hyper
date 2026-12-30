"use client";

import { useMotionTemplate, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useMemo, useRef } from "react";

import Phrases from "@/components/intro/Phrases";

export interface RiverPoint {
  date: string;
  price: number;
  bands: number[];
}

const W = 1000;
const H = 420;

// The valuation river, pinned to the screen while the scroll plays five years of prices from left to
// right. Real figures; with reduced motion the finished chart is simply there.
export default function RiverStory({
  points,
  title,
  lead,
  finding,
  caption,
  legend,
}: {
  points: RiverPoint[];
  title: string;
  lead: string;
  /** what the finished chart says, shown when the line arrives at today */
  finding: string;
  caption: string;
  legend: { price: string; band: string };
}) {
  const ref = useRef<HTMLElement>(null);
  const still = useReducedMotion();
  const shape = useMemo(() => {
    const max = Math.max(...points.flatMap((p) => [p.price, ...p.bands])) * 1.04;
    const x = (i: number) => (i / (points.length - 1)) * W;
    const y = (v: number) => H - (v / max) * H;
    const area = (low: number, high: number) =>
      `M${points.map((p, i) => `${x(i).toFixed(1)} ${y(p.bands[high]).toFixed(1)}`).join("L")}L${points
        .map((p, i) => `${x(i).toFixed(1)} ${y(p.bands[low]).toFixed(1)}`)
        .reverse()
        .join("L")}Z`;
    return {
      outer: area(0, 4),
      inner: area(1, 3),
      price: `M${points.map((p, i) => `${x(i).toFixed(1)} ${y(p.price).toFixed(1)}`).join("L")}`,
      tops: points.map((p) => (y(p.price) / H) * 100),
      years: [...new Set(points.map((p) => p.date.slice(0, 4)))].slice(1).map((year) => ({
        year,
        at: (points.findIndex((p) => p.date.startsWith(year)) / (points.length - 1)) * 100,
      })),
    };
  }, [points]);

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.0005 });
  const drawn = useTransform(smooth, [0.04, 0.78], [6, 100], { clamp: true });
  const hidden = useTransform(drawn, (v) => 100 - v);
  const clipPath = useMotionTemplate`inset(-10% ${hidden}% -10% 0)`;
  const left = useMotionTemplate`${drawn}%`;
  const top = useTransform(drawn, (v) => `${shape.tops[Math.round((v / 100) * (points.length - 1))]}%`);
  const chartScale = useTransform(smooth, [0, 0.5], [0.94, 1]);
  const end = useTransform(smooth, [0.76, 0.9], [0, 1]);
  const endY = useTransform(smooth, [0.76, 0.9], [18, 0]);

  return (
    <section ref={ref} aria-labelledby="intro-river" className={still ? "py-24 sm:py-32" : "h-[260svh]"}>
      <div className={`flex flex-col justify-center gap-8 overflow-hidden px-5 sm:gap-10 sm:px-8 ${still ? "" : "sticky top-14 h-[calc(100svh-3.5rem)] pb-14 sm:pb-0"}`}>
        <div className="mx-auto w-full max-w-[60rem]">
          <h2 id="intro-river" className="intro-h2">
            <Phrases text={title} />
          </h2>
          <p className="intro-lead mt-4 max-w-xl">{lead}</p>
        </div>
        <m.figure className="mx-auto w-full max-w-[60rem]" style={still ? undefined : { scale: chartScale }}>
          <div role="img" aria-label={`${caption}。${finding}`} className="relative h-[34svh] min-h-52 sm:h-[42svh]">
            <m.div className="absolute inset-0" style={still ? undefined : { clipPath }}>
              <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="size-full overflow-visible" aria-hidden="true">
                <path d={shape.outer} fill="var(--color-brand)" fillOpacity="0.16" />
                <path d={shape.inner} fill="var(--color-brand)" fillOpacity="0.3" />
                <path d={shape.price} fill="none" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </svg>
            </m.div>
            <m.span aria-hidden="true" className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-4 ring-ink/20" style={still ? { left: "100%", top: `${shape.tops.at(-1)}%` } : { left, top }} />
          </div>
          <div aria-hidden="true" className="relative mt-3 h-5 text-xs tabular-nums text-muted">
            {shape.years.map((y) => (
              <span key={y.year} className={`absolute ${y.at < 5 ? "" : "-translate-x-1/2"}`} style={{ left: `${y.at}%` }}>
                {y.year}
              </span>
            ))}
          </div>
          <figcaption className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-ink" />
              {legend.price}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-brand/40" />
              {legend.band}
            </span>
            <span>{caption}</span>
          </figcaption>
        </m.figure>
        <m.p className="mx-auto w-full max-w-[60rem] text-[21px] font-semibold leading-snug tracking-tight text-ink sm:text-[28px]" style={still ? undefined : { opacity: end, y: endY }}>
          {finding}
        </m.p>
      </div>
    </section>
  );
}
