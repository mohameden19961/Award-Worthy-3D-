import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { useLoop } from '@/hooks/useLoop';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { TAU } from '@/lib/math';
import styles from './MastDrop.module.css';
import { answer, END, exposures, finish, LANDING, lead, look, MAST, sail, setSail, tryAgain, type Voyage } from './voyage';

type Guess = 'behind' | 'foot' | 'ahead';
type View = 'shore' | 'deck';

const GUESSES: Array<{ id: Guess; label: string }> = [
  { id: 'behind', label: 'Behind the mast' },
  { id: 'foot', label: 'At its foot' },
  { id: 'ahead', label: 'Ahead of it' },
];

const DECK = 1.7; // Metres above the water.
const BOW = 9.2;
const STERN = 7.7;
/** Bow to stern, and all the way the ship sails across the picture. */
const SPAN = STERN + lead(END) + BOW;
const VIEW_H = 27;
const VIEW_W = SPAN + 1.6;

/**
 * Galileo's ship. The visitor commits to an answer before seeing the experiment, because
 * a prediction you have made yourself is one you will remember being wrong about.
 */
export function MastDrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const [guess, setGuess] = useState<Guess | null>(null);
  const [landed, setLanded] = useState(false);
  const [view, setView] = useState<View>('shore');
  const result = useRef<HTMLParagraphElement>(null);
  const voyage = useRef(setSail());
  const aboard = landed && view === 'deck';

  const choose = (id: Guess) => {
    answer(voyage.current);
    setView('shore');
    setLanded(false);
    setGuess(id);
  };
  const again = () => {
    tryAgain(voyage.current);
    setLanded(false);
    setGuess(null);
  };

  useLoop(
    canvas,
    (_, dt) => {
      const s = voyage.current;
      sail(s, dt, aboard);
      if (s.asked && s.t >= LANDING && !landed) setLanded(true);
      if (canvas.current) paint(canvas.current, s);
    },
    !reduced,
  );

  // Without motion there is no loop: each change shows its finished picture.
  useEffect(() => {
    if (!reduced) return;
    const still = () => {
      finish(voyage.current, aboard);
      if (canvas.current) paint(canvas.current, voyage.current);
    };
    still();
    if (guess) setLanded(true);
    window.addEventListener('resize', still);
    return () => window.removeEventListener('resize', still);
  }, [reduced, guess, aboard]);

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

function paint(el: HTMLCanvasElement, s: Voyage) {
  const ctx = el.getContext('2d');
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (!ctx || !w || !h) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
    el.width = Math.round(w * ratio);
    el.height = Math.round(h * ratio);
  }
  const { camera, ball, lean } = look(s);
  const k = Math.min(h / VIEW_H, w / VIEW_W);
  const originX = (w - SPAN * k) / 2 + STERN * k;
  const water = h - 3.6 * k;
  const X = (x: number) => originX + (x - camera) * k;
  const Y = (y: number) => water - y * k;
  const r = 0.62 * k;
  /** The scenery that has gone by. */
  const passed = camera + s.drift;

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);

  // Far shore, so there is something to be moving past. It is far away, so it passes slowly.
  ctx.fillStyle = '#262b3f';
  ctx.beginPath();
  ctx.moveTo(0, water);
  for (let x = 0; x <= w + 8; x += 8) {
    const u = (x / k + passed * 0.4) * 0.35;
    const rise = Math.max(0, Math.sin(u * 0.32) + 0.55 * Math.sin(u * 0.71 + 1.3) - 0.35);
    ctx.lineTo(x, water - rise * 2.8 * k);
  }
  ctx.lineTo(w, water);
  ctx.fill();

  ctx.save();
  ctx.translate(X(s.ship), Y(0));
  ctx.rotate(lean);
  // Mast, yard and lookout
  ctx.strokeStyle = '#8e92ad';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, 0.3 * k);
  ctx.beginPath();
  ctx.moveTo(0, -DECK * k);
  ctx.lineTo(0, -(DECK + MAST + 1.4) * k);
  ctx.stroke();
  ctx.lineWidth = Math.max(1, 0.06 * k);
  ctx.strokeStyle = '#4b5070';
  ctx.beginPath();
  for (const x of [-6.2, -4.4, 4.4, 6.6]) {
    ctx.moveTo(0, -(DECK + MAST) * k);
    ctx.lineTo(x * k, -DECK * k);
  }
  ctx.stroke();
  ctx.fillStyle = '#8e92ad';
  ctx.fillRect(-0.9 * k, -(DECK + MAST) * k, 2.6 * k, 0.28 * k);
  // Pennant streams backwards
  const flutter = (i: number) => 0.12 * Math.sin(s.time * 8.4 + i * 0.8);
  ctx.fillStyle = '#8b7cff';
  ctx.beginPath();
  ctx.moveTo(0, -(DECK + MAST + 1.4) * k);
  for (let i = 0; i <= 10; i++) ctx.lineTo(-i * 0.28 * k, -(DECK + MAST + 1.4 - i * 0.04 + flutter(i)) * k);
  for (let i = 10; i >= 0; i--) ctx.lineTo(-i * 0.28 * k, -(DECK + MAST + 0.5 + i * 0.04 + flutter(i)) * k);
  ctx.fill();
  // Hull
  ctx.fillStyle = '#d9dcec';
  ctx.beginPath();
  ctx.moveTo(-7.6 * k, -2.5 * k);
  ctx.lineTo(-7 * k, -DECK * k);
  ctx.lineTo(7 * k, -DECK * k);
  ctx.quadraticCurveTo(8.2 * k, -2 * k, 9.2 * k, -2.7 * k);
  ctx.quadraticCurveTo(8 * k, 0.4 * k, 5.4 * k, 1.2 * k);
  ctx.lineTo(-5.6 * k, 1.2 * k);
  ctx.quadraticCurveTo(-7.4 * k, 0.3 * k, -7.6 * k, -2.5 * k);
  ctx.fill();
  ctx.restore();

  // Each exposure lights up as it is taken, then stays as a faint ring.
  ctx.lineWidth = 1.2;
  for (const { at, x, y } of exposures(s)) {
    const fresh = Math.exp(-6 * (s.trailEnd - at));
    ctx.beginPath();
    ctx.arc(X(x) + 0.95 * k, Y(DECK + y) - r, r, 0, TAU);
    ctx.fillStyle = `rgba(255,150,88,${(0.14 + 0.4 * fresh) * s.trail})`;
    ctx.strokeStyle = `rgba(255,170,114,${0.75 * s.trail})`;
    ctx.fill();
    ctx.stroke();
  }

  // The ball never leaves the ship's side. That is the whole point.
  ctx.save();
  ctx.translate(X(s.ship), Y(0));
  ctx.rotate(lean);
  ctx.translate(0.95 * k, -(DECK + ball) * k - r);
  const shade = ctx.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.1, 0, 0, r);
  shade.addColorStop(0, '#fff3e6');
  shade.addColorStop(0.4, '#ff9f66');
  shade.addColorStop(1, '#7d3310');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Sea. It passes by, and it swells a little even when nothing passes.
  ctx.fillStyle = '#0d1a2b';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 6; x += 6) {
    const u = x / k + passed;
    ctx.lineTo(x, water + 0.35 * k + 0.16 * k * Math.sin(u * 1.1 + s.time * 0.8) + 0.08 * k * Math.sin(u * 2.3 + 1 - s.time * 0.6));
  }
  ctx.lineTo(w, h);
  ctx.fill();
}
