import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { useInView } from '@/hooks/useInView';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { damp, TAU } from '@/lib/math';
import styles from './MastDrop.module.css';

type Guess = 'behind' | 'foot' | 'ahead';
type View = 'shore' | 'deck';

const GUESSES: Array<{ id: Guess; label: string }> = [
  { id: 'behind', label: 'Behind the mast' },
  { id: 'foot', label: 'At its foot' },
  { id: 'ahead', label: 'Ahead of it' },
];

const G = 9.81;
const MAST = 18; // metres
const SPEED = 6; // metres per second
const HOLD = 0.7; // seconds between the answer and the release
const FALL = Math.sqrt((2 * MAST) / G);
const FLASH = 0.16;
const VIEW_H = 27;
const VIEW_W = 35;

/**
 * Galileo's ship. The visitor commits to an answer before seeing the experiment, because
 * a prediction you have made yourself is one you will remember being wrong about.
 */
export function MastDrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const visible = useInView(canvas);
  const [guess, setGuess] = useState<Guess | null>(null);
  const [landed, setLanded] = useState(false);
  const [view, setView] = useState<View>('shore');
  const result = useRef<HTMLParagraphElement>(null);
  const sim = useRef({ t: 0, sea: 0, deck: 0 });

  const choose = (id: Guess) => {
    sim.current.t = 0;
    sim.current.deck = 0;
    setView('shore');
    setLanded(false);
    setGuess(id);
  };
  const again = () => {
    sim.current.t = 0;
    setLanded(false);
    setGuess(null);
  };

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    let frame = 0;
    let last = 0;
    const end = HOLD + FALL;
    if (guess && reduced) sim.current.t = end;

    const draw = (dt: number) => {
      const s = sim.current;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
      }
      if (guess) s.t = Math.min(end, s.t + dt);
      else s.sea += dt * SPEED;
      s.deck = damp(s.deck, landed && view === 'deck' ? 1 : 0, reduced ? 1e3 : 5, dt || 1);
      if (guess && s.t >= end && !landed) setLanded(true);

      const k = Math.min(h / VIEW_H, w / VIEW_W);
      const ship = guess ? s.t * SPEED : 0;
      const camera = ship * s.deck;
      const sway = guess ? 0 : Math.sin(s.sea * 0.16) * 0.012;
      const originX = (w - 33.2 * k) / 2 + 7.7 * k; // Bow to stern, plus the distance sailed, centred.
      const water = h - 3.6 * k;
      const X = (x: number) => originX + (x - camera) * k;
      const Y = (y: number) => water - y * k;
      const deckY = 1.7;

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Far shore, so there is something to be moving past.
      ctx.fillStyle = '#262b3f';
      ctx.beginPath();
      ctx.moveTo(0, water);
      for (let x = 0; x <= w + 8; x += 8) {
        const u = (x / k + camera + s.sea) * 0.35;
        const rise = Math.max(0, Math.sin(u * 0.32) + 0.55 * Math.sin(u * 0.71 + 1.3) - 0.35);
        ctx.lineTo(x, water - rise * 2.8 * k);
      }
      ctx.lineTo(w, water);
      ctx.fill();

      // Exposures of the ball, one every FLASH seconds.
      const fallen = Math.max(0, s.t - HOLD);
      const r = 0.62 * k;
      const place = (t: number) => {
        const drop = Math.max(0, t - HOLD);
        const world = t * SPEED;
        const from = world + (ship - world) * s.deck; // From the deck, the ship's own motion drops out.
        return [X(from) + 0.95 * k, Y(deckY + MAST - 0.5 * G * drop * drop) - r] as const;
      };

      ctx.save();
      ctx.translate(X(ship), Y(0));
      ctx.rotate(sway);
      // Mast, yard and lookout
      ctx.strokeStyle = '#8e92ad';
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2, 0.3 * k);
      ctx.beginPath();
      ctx.moveTo(0, -deckY * k);
      ctx.lineTo(0, -(deckY + MAST + 1.4) * k);
      ctx.stroke();
      ctx.lineWidth = Math.max(1, 0.06 * k);
      ctx.strokeStyle = '#4b5070';
      ctx.beginPath();
      for (const x of [-6.2, -4.4, 4.4, 6.6]) {
        ctx.moveTo(0, -(deckY + MAST) * k);
        ctx.lineTo(x * k, -deckY * k);
      }
      ctx.stroke();
      ctx.fillStyle = '#8e92ad';
      ctx.fillRect(-0.9 * k, -(deckY + MAST) * k, 2.6 * k, 0.28 * k);
      // Pennant streams backwards
      ctx.fillStyle = '#8b7cff';
      ctx.beginPath();
      ctx.moveTo(0, -(deckY + MAST + 1.4) * k);
      for (let i = 0; i <= 10; i++) ctx.lineTo(-i * 0.28 * k, -(deckY + MAST + 1.4 - i * 0.04 + 0.12 * Math.sin((s.sea + ship) * 1.4 + i * 0.8)) * k);
      for (let i = 10; i >= 0; i--) ctx.lineTo(-i * 0.28 * k, -(deckY + MAST + 0.5 + i * 0.04 + 0.12 * Math.sin((s.sea + ship) * 1.4 + i * 0.8)) * k);
      ctx.fill();
      // Hull
      ctx.fillStyle = '#d9dcec';
      ctx.beginPath();
      ctx.moveTo(-7.6 * k, -2.5 * k);
      ctx.lineTo(-7 * k, -deckY * k);
      ctx.lineTo(7 * k, -deckY * k);
      ctx.quadraticCurveTo(8.2 * k, -2 * k, 9.2 * k, -2.7 * k);
      ctx.quadraticCurveTo(8 * k, 0.4 * k, 5.4 * k, 1.2 * k);
      ctx.lineTo(-5.6 * k, 1.2 * k);
      ctx.quadraticCurveTo(-7.4 * k, 0.3 * k, -7.6 * k, -2.5 * k);
      ctx.fill();
      ctx.restore();

      if (guess) {
        for (let t = HOLD; t < s.t; t += FLASH) {
          const [x, y] = place(t);
          ctx.beginPath();
          ctx.arc(x, y, r, 0, TAU);
          ctx.fillStyle = 'rgba(255,150,88,.14)';
          ctx.strokeStyle = 'rgba(255,170,114,.75)';
          ctx.lineWidth = 1.2;
          ctx.fill();
          ctx.stroke();
        }
      }
      const [bx, by] = guess ? place(HOLD + fallen) : [X(0) + 0.95 * k, Y(deckY + MAST) - r];
      const shade = ctx.createRadialGradient(bx - r * 0.4, by - r * 0.45, r * 0.1, bx, by, r);
      shade.addColorStop(0, '#fff3e6');
      shade.addColorStop(0.4, '#ff9f66');
      shade.addColorStop(1, '#7d3310');
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, TAU);
      ctx.fill();

      // Sea
      ctx.fillStyle = '#0d1a2b';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + 6; x += 6) {
        const u = x / k + camera + s.sea;
        ctx.lineTo(x, water + 0.35 * k + 0.16 * k * Math.sin(u * 1.1) + 0.08 * k * Math.sin(u * 2.3 + 1));
      }
      ctx.lineTo(w, h);
      ctx.fill();
    };

    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      draw(dt);
      frame = requestAnimationFrame(tick);
    };
    if (reduced) {
      draw(0);
      const redraw = () => draw(0);
      window.addEventListener('resize', redraw);
      return () => window.removeEventListener('resize', redraw);
    }
    if (visible) frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [guess, landed, view, visible, reduced]);

  useEffect(() => {
    if (landed) result.current?.focus({ preventScroll: true });
  }, [landed]);

  return (
    <div className={styles.root}>
      <canvas
        ref={canvas}
        className={styles.canvas}
        role="img"
        aria-label={
          landed
            ? `The ball fell in ${view === 'shore' ? 'a curve, keeping pace with the ship' : 'a straight line beside the mast'} and landed at the foot of the mast.`
            : 'A ship sails to the right at a steady speed. A ball is held at the top of its mast.'
        }
      />
      <div className={styles.panel}>
        {!landed ? (
          <>
            <p className={styles.question} id="mast-question">
              A ship sails on at a steady speed. A sailor at the top of the mast lets go of a ball. Where does it land?
            </p>
            <div className={styles.guesses} role="group" aria-labelledby="mast-question">
              {GUESSES.map((g) => (
                <button key={g.id} type="button" disabled={guess !== null} data-picked={guess === g.id} onClick={() => choose(g.id)}>
                  {g.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p ref={result} tabIndex={-1} className={styles.question}>
              {guess === 'foot' ? 'Yes. It lands at the foot of the mast.' : `Not ${guess === 'behind' ? 'behind' : 'ahead'}. It lands at the foot of the mast.`}
            </p>
            <p>
              The ball was already sailing when you let go, at the same speed as the ship, and nothing took that away. Falling was added on top. From the deck it drops straight down. From the shore the same ball draws a curve.
            </p>
            <Segmented
              legend="Watch from"
              hideLegend
              value={view}
              onChange={setView}
              options={[
                { value: 'shore', label: 'From the shore' },
                { value: 'deck', label: 'From the deck' },
              ]}
            />
            <Button variant="outline" size="sm" icon={RotateCcw} onClick={again} className={styles.again}>
              Ask me again
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
