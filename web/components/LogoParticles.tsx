"use client";

import { useEffect, useRef, useState } from "react";

import HyMark from "@/components/HyMark";
import { darkness } from "@/lib/eclipse";
import { buildParticles, STRIDE } from "@/lib/markParticles";
import { themeProgress } from "@/lib/themeProgress";

// The HY mark in particles, for the sign-in screen: a turning galaxy bursts and settles into the mark
// as a solid, which then sways slowly. Particles near the pointer light up and give way; a tap sends
// them through the galaxy once more. Plain WebGL, one draw call, positions worked out on the graphics
// chip. Without WebGL the flat mark is shown; with reduced motion the finished mark stands still.

/** top, middle and bottom of the mark: light on a dark page (pearl, copper, deep copper), and on a light
 *  page grains of blue instead (the --color-mark of globals.css in the middle), darkest at the foot */
const NIGHT = [1.0, 0.93, 0.86, 0.95, 0.68, 0.48, 0.66, 0.33, 0.2];
const DAY = [0.16, 0.56, 0.9, 0.08, 0.38, 0.71, 0.03, 0.18, 0.42];

const GALAXY_S = 1.5;
const GATHER_S = 2.3;
/** the finished mark is looked at for a moment before `onGathered` */
const REST_S = 0.7;
const SCATTER_S = 0.75;

const VERTEX = `
precision highp float;
attribute vec3 mark, normal, galaxy, away;
attribute vec2 rnd;
uniform vec2 res, centre, pointer;
uniform float scale, time, morph, yaw, pitch, dpr, lit, fade, day;
uniform vec3 top, middle, bottom;
varying vec3 tone;
varying float alpha;
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
void main() {
  float r = rnd.x;
  // everyone sets off at a slightly different moment
  float m = clamp(morph * 1.55 - r * .55, 0., 1.);
  m = m * m * (3. - 2. * m);
  float dust = step(r, .012);          // a few never join and drift about
  mat3 turn = rotX(pitch) * rotY(yaw);
  vec3 g = rotX(.36) * rotY(time * .55 + 1.2 / (.25 + length(galaxy.xz))) * galaxy;
  vec3 p = mix(g, turn * mark, m);
  float burst = sin(m * 3.14159);
  p += away * burst * (.25 + 1.15 * r);
  p += .05 * burst * sin(p.yzx * 9. + time * 2.);
  p += .0035 * sin(time * 1.3 + r * 90. + mark.yzx * 14.);
  p = mix(p, away * (1.1 + .5 * sin(r * 999.)) + .05 * sin(time * .3 + r * 4000. + away), dust);

  float persp = 1. / (1. - p.z * .42);
  vec2 px = centre + vec2(p.x, -p.y) * persp * scale; // screen pixels, y down
  // the pointer: light, and a little room around it
  vec2 off = px - pointer;
  float d = length(off) / (scale * .17);
  float near = exp(-d * d) * lit;
  px += normalize(off + .001) * near * scale * .016;

  float facing = (turn * normal).z;
  float shade = mix(1., .16 + .95 * smoothstep(-.15, 1., facing), m);
  // a band of light passes over the finished mark now and then
  float band = mark.x * .8 + mark.y * .6 - (mod(time * .42, 3.4) - 1.2);
  shade += m * .9 * exp(-band * band * 90.) * step(0., facing);
  float h = clamp(mix(.5 + g.y * 1.2 - length(galaxy) * .55 + .35, mark.y + .5, m), 0., 1.);
  tone = h > .5 ? mix(middle, top, h * 2. - 1.) : mix(bottom, middle, h * 2.);
  tone = mix(tone, mix(vec3(1., .97, .93), vec3(0., .66, 1.), day), min(1., near * .9));
  float core = (1. - m) * exp(-dot(galaxy, galaxy) * 60.);
  alpha = fade * (rnd.y * shade * .74 + near * .8 + core * .4);
  alpha = mix(alpha, fade * (.35 + .3 * sin(time + r * 5000.)), dust);
  alpha *= 1.25 + .1 * day;
  gl_Position = vec4(px / res * 2. - 1., 0., 1.);
  gl_Position.y *= -1.;
  gl_PointSize = dpr * persp * (1.15 + .75 * rnd.y + near * 1.6 + burst * r * 2. + dust * 2.) * clamp(scale / 300., .8, 1.35);
}`;

const FRAGMENT = `
precision mediump float;
uniform mediump float shine;
varying vec3 tone;
varying float alpha;
void main() {
  float d = length(gl_PointCoord - .5);
  float a = min(alpha, 1.3) * smoothstep(.5, .12, d);
  vec3 light = min(tone * min(a, mix(1., 1.3, shine)), 1.);
  // a premultiplied colour may never exceed its alpha: Safari draws such pixels in wrong colours or not at all
  // light: only as opaque as it is bright; grains: opaque
  gl_FragColor = vec4(light, mix(min(a, 1.), max(light.r, max(light.g, light.b)), shine));
}`;

function compile(gl: WebGLRenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

/** `className` sizes the space the mark stands in; the particles themselves may fly over the whole screen. */
export default function LogoParticles({
  className,
  play = 0,
  leaving = false,
  onGathered,
}: {
  className?: string;
  /** a new number sends the particles through the galaxy again */
  play?: number;
  /** the mark comes apart as the screen opens */
  leaving?: boolean;
  /** the mark stands complete, once per play */
  onGathered?: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [flat, setFlat] = useState(false);
  const wish = useRef({ play, leaving, onGathered });
  useEffect(() => {
    wish.current = { play, leaving, onGathered };
  });
  // nothing moves (reduced motion, no WebGL): the mark is complete from the start
  const [still, setStill] = useState(false);
  useEffect(() => {
    if (!still && !flat) return;
    const timer = window.setTimeout(() => wish.current.onGathered?.(), 1400);
    return () => window.clearTimeout(timer);
  }, [still, flat, play]);

  useEffect(() => {
    const el = canvas.current;
    const box = stage.current;
    if (!el || !box) return;
    const gl = el.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    const program = gl && compile(gl);
    if (!gl || !program) {
      setFlat(true);
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setStill(still);
    const count = window.innerWidth < 768 ? 34000 : 56000;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, buildParticles(count), gl.STATIC_DRAW);
    let at = 0;
    for (const [name, size] of [["mark", 3], ["normal", 3], ["galaxy", 3], ["away", 3], ["rnd", 2]] as const) {
      const loc = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, at * 4);
      at += size;
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const names = ["res", "centre", "pointer", "scale", "time", "morph", "yaw", "pitch", "dpr", "lit", "fade", "day", "shine", "top", "middle", "bottom"] as const;
    const u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)])) as Record<(typeof names)[number], WebGLUniformLocation | null>;
    // the theme switch on this screen changes the page under the mark, and the mark with it
    const theme = themeProgress();
    let painted = -1;
    const colour = () => {
      const day = 1 - darkness(theme.get());
      if (day === painted) return;
      painted = day;
      const mix = NIGHT.map((v, i) => v + (DAY[i] - v) * day);
      gl.uniform3fv(u.top, mix.slice(0, 3));
      gl.uniform3fv(u.middle, mix.slice(3, 6));
      gl.uniform3fv(u.bottom, mix.slice(6, 9));
      gl.uniform1f(u.day, day);
      gl.uniform1f(u.shine, 1 - day);
    };

    let w = 0;
    let h = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      gl.viewport(0, 0, el.width, el.height);
      gl.uniform2f(u.res, w, h);
      gl.uniform1f(u.dpr, dpr);
      if (still) draw(0);
    };

    // where the light is, and where it is heading
    const light = { x: 0, y: 0, on: 0, toX: 0, toY: 0, to: 0 };
    let yaw = 0;
    let pitch = 0;
    let clock = 0;
    let started = 0; // seconds on the clock when the galaxy appeared
    // where the mark stands; it glides there when the screen around it is laid out anew
    let place: { x: number; y: number; scale: number } | null = null;
    let last = 0;
    let frame = 0;
    let played = wish.current.play;
    let told = false;
    let left = -1; // when it began to come apart

    function draw(dt: number) {
      if (!gl || !box) return;
      const r = box.getBoundingClientRect();
      const goal = { x: r.left + r.width / 2, y: r.top + r.height / 2, scale: Math.min(r.height * 0.84, r.width * 0.84) };
      const glide = place && !still ? 1 - Math.exp(-dt * 5) : 1;
      const from = place ?? goal;
      place = { x: from.x + (goal.x - from.x) * glide, y: from.y + (goal.y - from.y) * glide, scale: from.scale + (goal.scale - from.scale) * glide };
      const centre = place;
      const scale = place.scale;
      const t = clock - started;
      const ready = ease((t - GALAXY_S - GATHER_S * 0.7) / 1.5);
      const follow = 1 - Math.exp(-dt * 7);
      light.x += (light.toX - light.x) * follow;
      light.y += (light.toY - light.y) * follow;
      light.on += (light.to - light.on) * follow;
      // sways by itself, and turns towards the pointer; arrives out of a full turn
      const aimX = light.on * Math.max(-1, Math.min(1, (light.x - centre.x) / (w / 2)));
      const aimY = light.on * Math.max(-1, Math.min(1, (light.y - centre.y) / (h / 2)));
      yaw = still ? -0.42 : -0.1 + 0.5 * Math.sin(clock * 0.55) * ready + 0.45 * aimX - (1 - ease((t - GALAXY_S) / (GATHER_S + 0.9))) * 5.2;
      pitch = still ? 0.16 : 0.12 + 0.07 * Math.sin(clock * 0.4) + 0.25 * aimY;
      colour();
      gl.uniform2f(u.centre, centre.x, centre.y);
      gl.uniform2f(u.pointer, light.x, light.y);
      gl.uniform1f(u.lit, light.on);
      gl.uniform1f(u.scale, scale);
      gl.uniform1f(u.time, still ? 1 : clock);
      gl.uniform1f(u.morph, still ? 1 : Math.max(0, Math.min(1, (t - GALAXY_S) / GATHER_S)) * (left < 0 ? 1 : 1 - 0.45 * ease((clock - left) / SCATTER_S)));
      gl.uniform1f(u.yaw, yaw);
      gl.uniform1f(u.pitch, pitch);
      gl.uniform1f(u.fade, still ? 1 : ease(clock / 0.9));
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, count);
    }

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;
      if (wish.current.play !== played) {
        played = wish.current.play;
        started = clock - GALAXY_S * 0.45;
        told = false;
      }
      if (wish.current.leaving !== left >= 0) left = wish.current.leaving ? clock : -1;
      if (!told && clock - started > GALAXY_S + GATHER_S + REST_S) {
        told = true;
        wish.current.onGathered?.();
      }
      draw(dt);
    };

    const onMove = (e: PointerEvent) => {
      if (light.on < 0.02) Object.assign(light, { x: e.clientX, y: e.clientY });
      Object.assign(light, { toX: e.clientX, toY: e.clientY, to: 1 });
    };
    const onLeave = () => (light.to = 0);
    const onUp = (e: PointerEvent) => e.pointerType !== "mouse" && onLeave();
    const again = () => {
      // only once the mark is complete
      if (clock - started > GALAXY_S + GATHER_S) started = clock - GALAXY_S * 0.45;
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frame);
      setFlat(true);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(el);
    ro.observe(box); // the still mark is drawn again when its place changes
    resize();
    const offTheme = theme.on("change", () => still && draw(0));
    el.addEventListener("webglcontextlost", onLost);
    if (!still) {
      frame = requestAnimationFrame((now) => {
        last = now;
        tick(now);
      });
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerdown", onMove, { passive: true });
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onLeave);
      document.documentElement.addEventListener("pointerleave", onLeave);
      box.addEventListener("click", again);
    }
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      offTheme();
      el.removeEventListener("webglcontextlost", onLost);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onLeave);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      box.removeEventListener("click", again);
      gl.deleteProgram(program);
    };
  }, []);

  return (
    <>
      {!flat && <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 h-full w-full" />}
      <div ref={stage} aria-hidden="true" className={`flex items-center justify-center ${className ?? ""}`}>
        {flat && <HyMark className="h-3/5 w-auto text-mark" />}
      </div>
    </>
  );
}
