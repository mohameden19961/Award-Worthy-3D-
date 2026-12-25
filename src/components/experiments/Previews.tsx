import { useRef, type RefObject } from 'react';
import { useLoop } from '@/hooks/useLoop';
import { Scrub } from '@/components/ui/Scrub';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { clamp, damp, lerp, TAU } from '@/lib/math';
import { trueAnomaly } from '@/physics/kepler';
import styles from './Previews.module.css';

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number, time: number, dt: number) => void;

/** Sizes a canvas to its box and device, then redraws it each frame while visible. */
function useCanvas(ref: RefObject<HTMLCanvasElement | null>, draw: Draw, active: boolean) {
  useLoop(
    ref,
    (time, dt) => {
      const el = ref.current;
      const ctx = el?.getContext('2d');
      if (!el || !ctx) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      draw(ctx, w, h, time, dt);
    },
    active,
  );
}

const local = (event: React.PointerEvent<HTMLElement>) => {
  const box = event.currentTarget.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
};

/* ------------------------------------------------------------- Needle field */

interface Mass {
  x: number;
  y: number;
  m: number;
}

/** Every needle points down: toward whatever mass is nearest and heaviest. */
export function NeedleField() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const lead = useRef<Mass>({ x: 0, y: 0, m: 0 });
  const placed = useRef<Mass[]>([]);

  useCanvas(
    canvas,
    (ctx, w, h, time, dt) => {
      const still = dt === 0;
      const goal = pointer.current ?? { x: w * (w < 700 ? 0.5 + 0.3 * Math.cos(time * 0.37) : 0.7 + 0.2 * Math.cos(time * 0.37)), y: h * (0.38 + 0.2 * Math.sin(time * 0.53)) };
      const l = lead.current;
      l.x = still || l.m === 0 ? goal.x : damp(l.x, goal.x, 6, dt);
      l.y = still || l.m === 0 ? goal.y : damp(l.y, goal.y, 6, dt);
      l.m = 1;
      const masses = [l, ...placed.current.map((p) => ({ x: p.x * w, y: p.y * h, m: p.m }))];
      const gap = w < 700 ? 26 : 34;
      const reach = 24000;
      const columns = Math.ceil(w / gap);
      const rows = Math.ceil(h / gap);
      ctx.lineCap = 'round';
      for (let j = 0; j <= rows; j++) {
        for (let i = 0; i <= columns; i++) {
          const x = (i + (j % 2 ? 0.5 : 0)) * gap;
          const y = j * gap;
          let gx = 0;
          let gy = 0;
          for (const mass of masses) {
            const dx = mass.x - x;
            const dy = mass.y - y;
            const d2 = dx * dx + dy * dy + 900;
            const k = (mass.m * reach) / (d2 * Math.sqrt(d2));
            gx += dx * k;
            gy += dy * k;
          }
          const g = Math.hypot(gx, gy);
          const pull = clamp(g / 5, 0, 1) ** 0.55;
          const length = lerp(4, gap * 0.82, pull);
          const ux = gx / (g || 1);
          const uy = gy / (g || 1);
          ctx.strokeStyle = `hsl(${lerp(228, 247, pull)} ${lerp(12, 100, pull)}% ${lerp(28, 76, pull)}%)`;
          ctx.lineWidth = lerp(1, 2.6, pull);
          ctx.beginPath();
          ctx.moveTo(x - ux * length * 0.5, y - uy * length * 0.5);
          ctx.lineTo(x + ux * length * 0.5, y + uy * length * 0.5);
          ctx.stroke();
        }
      }
      for (const mass of masses) {
        const r = 15 + mass.m * 7;
        const shade = ctx.createRadialGradient(mass.x - r * 0.35, mass.y - r * 0.4, r * 0.1, mass.x, mass.y, r);
        shade.addColorStop(0, '#ffffff');
        shade.addColorStop(0.35, '#c9c6e6');
        shade.addColorStop(1, '#4b456f');
        ctx.fillStyle = shade;
        ctx.beginPath();
        ctx.arc(mass.x, mass.y, r, 0, TAU);
        ctx.fill();
      }
    },
    !reduced,
  );

  return (
    <canvas
      ref={canvas}
      className={styles.canvas}
      role="img"
      aria-label="A field of needles, each pointing toward the nearest mass and glowing brighter where the pull is stronger."
      onPointerMove={(e) => (pointer.current = local(e))}
      onPointerLeave={() => (pointer.current = null)}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        placed.current = [...placed.current, { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height, m: 0.7 }].slice(-3);
      }}
    />
  );
}

/* ------------------------------------------------------------ Strobe bounce */

const G = 9.81;
const DROP = 1.7;

/** Height of a ball dropped from DROP metres, after t seconds, for a given restitution. */
function bounceAt(t: number, e: number) {
  const first = Math.sqrt((2 * DROP) / G);
  if (t < first) return { y: DROP - 0.5 * G * t * t, bounces: 0 };
  let v = Math.sqrt(2 * G * DROP) * e;
  let left = t - first;
  for (let n = 1; n < 40; n++) {
    const flight = (2 * v) / G;
    if (left < flight) return { y: v * left - 0.5 * G * left * left, bounces: n };
    left -= flight;
    v *= e;
    if (v < 0.05) break;
  }
  return { y: 0, bounces: 40 };
}

/** One flash every 40 milliseconds as a ball crosses the frame. Move sideways to change what it is made of. */
export function StrobeBounce() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const target = useRef(0.82);
  const e = useRef(0.82);
  const reading = useRef<HTMLSpanElement>(null);
  const aim = (value: number) => (target.current = value);

  useCanvas(
    canvas,
    (ctx, w, h, time, dt) => {
      e.current = dt ? damp(e.current, target.current, 7, dt) : target.current;
      if (reading.current) reading.current.textContent = e.current.toFixed(2);
      const floor = h - 34;
      const scale = (floor - 26) / DROP;
      const r = Math.max(9, h * 0.042);
      const span = 3.6; // seconds shown across the frame
      const X = (t: number) => (t / span) * (w + r * 2) - r;
      const Y = (t: number) => floor - r - bounceAt(t, e.current).y * scale * ((floor - r * 2 - 10) / (floor - 26));

      ctx.strokeStyle = 'rgba(255,214,186,.13)';
      ctx.lineWidth = 1;
      const grid = Math.max(28, h / 9);
      ctx.beginPath();
      for (let x = grid / 2; x < w; x += grid) {
        ctx.moveTo(Math.round(x) + 0.5, 0);
        ctx.lineTo(Math.round(x) + 0.5, floor);
      }
      for (let y = floor - grid; y > 0; y -= grid) {
        ctx.moveTo(0, Math.round(y) + 0.5);
        ctx.lineTo(w, Math.round(y) + 0.5);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,214,186,.6)';
      ctx.beginPath();
      ctx.moveTo(0, floor + 0.5);
      ctx.lineTo(w, floor + 0.5);
      ctx.stroke();

      const now = reduced ? span * 0.9 : (time * 0.75) % (span + 1.3);
      const step = w < 700 ? 0.075 : 0.045;
      for (let t = 0; t <= span; t += step) {
        const age = now - t;
        if (age < 0) break;
        const glow = clamp(1 - age / 3.4, 0.14, 0.75);
        ctx.fillStyle = `rgba(255,150,88,${glow * 0.16})`;
        ctx.strokeStyle = `rgba(255,170,114,${glow})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(X(t), Y(t), r, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      if (now <= span) {
        const x = X(now);
        const y = Y(now);
        const shade = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r);
        shade.addColorStop(0, '#fff3e6');
        shade.addColorStop(0.4, '#ff9f66');
        shade.addColorStop(1, '#7d3310');
        ctx.fillStyle = shade;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
    },
    !reduced,
  );

  return (
    <div className={styles.withReading}>
      <canvas
        ref={canvas}
        className={styles.canvas}
        role="img"
        aria-label="A strobe photograph of a bouncing ball. Each bounce is lower than the last."
      />
      <Scrub
        aria-label="Restitution of the bouncing ball"
        min={0.35}
        max={0.97}
        step={0.01}
        defaultValue={0.82}
        onChange={(event) => aim(Number(event.target.value))}
        onPointerMove={(event) => aim(clamp(0.35 + (local(event).x / event.currentTarget.clientWidth) * 0.62, 0.35, 0.97))}
        onPointerLeave={(event) => aim(Number(event.currentTarget.value))}
      />
      <p className={styles.reading}>
        Restitution <span ref={reading}>0.82</span>
      </p>
    </div>
  );
}

/* ------------------------------------------------------------- Kepler sweep */

const WEDGES = 16;

/** Sixteen wedges, each swept in the same time. Move sideways to stretch the orbit: shapes change, areas do not. */
export function KeplerSweep() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const target = useRef(0.56);
  const e = useRef(0.56);
  const phase = useRef(1);
  const reading = useRef<HTMLSpanElement>(null);
  const aim = (value: number) => (target.current = value);

  useCanvas(
    canvas,
    (ctx, w, h, _, dt) => {
      e.current = dt ? damp(e.current, target.current, 5, dt) : target.current;
      phase.current += dt * 0.7;
      if (reading.current) reading.current.textContent = e.current.toFixed(2);
      const ecc = e.current;
      const tilt = -0.16;
      const a = Math.min(w * 0.46, (h * 0.47) / Math.hypot(Math.sin(tilt), Math.sqrt(1 - ecc * ecc) * Math.cos(tilt)));
      // The star sits at a focus of the ellipse, which is itself centred in the frame.
      const sun = [w / 2 + a * ecc * Math.cos(tilt), h / 2 + a * ecc * Math.sin(tilt)] as const;
      const at = (mean: number) => {
        const nu = trueAnomaly(((mean + Math.PI) % TAU) - Math.PI, ecc);
        const r = (a * (1 - ecc * ecc)) / (1 + ecc * Math.cos(nu));
        return [sun[0] + Math.cos(nu + tilt) * r, sun[1] + Math.sin(nu + tilt) * r] as const;
      };
      const current = Math.floor(((phase.current % TAU) / TAU) * WEDGES);
      for (let i = 0; i < WEDGES; i++) {
        const behind = (current - i + WEDGES) % WEDGES;
        const glow = 1 - behind / WEDGES;
        ctx.fillStyle = `rgba(73,217,255,${(i % 2 ? 0.05 : 0.13) + 0.42 * glow ** 5})`;
        ctx.beginPath();
        ctx.moveTo(sun[0], sun[1]);
        const end = i === current ? (((phase.current % TAU) / TAU) * WEDGES) % 1 : 1;
        for (let k = 0; k <= 14; k++) ctx.lineTo(...at(((i + (k / 14) * end) / WEDGES) * TAU));
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(168,232,255,.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) ctx.lineTo(...at((i / 160) * TAU));
      ctx.stroke();

      const flare = ctx.createRadialGradient(...sun, 0, ...sun, a * 0.2);
      flare.addColorStop(0, '#fff');
      flare.addColorStop(0.12, '#ffe9c2');
      flare.addColorStop(0.2, 'rgba(255,176,92,.55)');
      flare.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.arc(...sun, a * 0.2, 0, TAU);
      ctx.fill();

      const [px, py] = at(phase.current % TAU);
      const r = Math.max(8, a * 0.034);
      const angle = Math.atan2(sun[1] - py, sun[0] - px);
      const shade = ctx.createRadialGradient(px + Math.cos(angle) * r * 0.6, py + Math.sin(angle) * r * 0.6, 0, px, py, r * 1.3);
      shade.addColorStop(0, '#eafaff');
      shade.addColorStop(0.5, '#3f9fd0');
      shade.addColorStop(1, '#08202f');
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
    },
    !reduced,
  );

  return (
    <div className={styles.withReading}>
      <canvas
        ref={canvas}
        className={styles.canvas}
        role="img"
        aria-label="A planet sweeping out sixteen wedges of equal area around a star."
      />
      <Scrub
        aria-label="Eccentricity of the orbit"
        min={0}
        max={0.8}
        step={0.01}
        defaultValue={0.56}
        onChange={(event) => aim(Number(event.target.value))}
        onPointerMove={(event) => aim(clamp((local(event).x / event.currentTarget.clientWidth) * 0.82, 0, 0.8))}
        onPointerLeave={(event) => aim(Number(event.currentTarget.value))}
      />
      <p className={styles.reading}>
        Eccentricity <span ref={reading}>0.56</span>
      </p>
    </div>
  );
}
