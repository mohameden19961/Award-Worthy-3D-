import { useRef, useState } from 'react';
import { Slider } from '@/components/ui/Slider';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { useLoop } from '@/hooks/useLoop';
import { collide1D } from '@/physics/collisions';
import styles from './Diagram.module.css';

const W = 720;
const TRACK = 130;
const V1 = 190;
const MEET = 340;
const LEAD = 1.35; // seconds before impact
const TAIL = 1.75;

/**
 * Two carts and their momentum before and after. The bars are the lesson: whatever the
 * masses or bounciness, the pair on the right always ends where the pair on the left did.
 */
export function CollisionDiagram({ showEnergy = false }: { showEnergy?: boolean }) {
  const [mass, setMass] = useState(2);
  const [e, setE] = useState(0.9);
  const reduced = useReducedMotion();
  const svg = useRef<SVGSVGElement>(null);
  const left = useRef<SVGGElement>(null);
  const right = useRef<SVGGElement>(null);
  const m2 = 1;
  const result = collide1D({ m1: mass, m2, v1: 1, v2: 0, e });
  const r1 = 20 + Math.cbrt(mass) * 12;
  const r2 = 32;

  useLoop(
    svg,
    (time) => {
      const t = reduced ? -0.8 : (time % (LEAD + TAIL)) - LEAD;
      const x1 = MEET - r1 + (t < 0 ? V1 * t : V1 * result.v1 * t);
      const x2 = MEET + r2 + (t < 0 ? 0 : V1 * result.v2 * t);
      left.current?.setAttribute('transform', `translate(${x1} 0)`);
      right.current?.setAttribute('transform', `translate(${x2} 0)`);
      const fade = Math.min(1, (time % (LEAD + TAIL)) * 4, (LEAD + TAIL - (time % (LEAD + TAIL))) * 4);
      const opacity = reduced ? '1' : String(fade);
      left.current?.setAttribute('opacity', opacity);
      right.current?.setAttribute('opacity', opacity);
    },
    !reduced,
  );

  const scale = 440 / 5; // SVG units per unit of momentum
  const origin = 160;
  const bar = (p: number, from: number) => ({ x: origin + (p >= 0 ? from : from + p) * scale, width: Math.max(0, Math.abs(p) * scale - 2) });
  const p1 = mass * result.v1;
  const p2 = m2 * result.v2;
  const rows = [
    { label: 'Before', y: 190, parts: [{ p: mass, from: 0, color: 'var(--viz-kinetic)' }] },
    {
      label: 'After',
      y: 226,
      parts: [
        { p: p1, from: 0, color: 'var(--viz-kinetic)' },
        { p: p2, from: Math.min(p1, 0) < 0 ? p1 : Math.max(p1, 0), color: 'var(--viz-potential)' },
      ],
    },
  ];
  const kept = result.energyAfter / result.energyBefore;

  return (
    <figure className={styles.figure}>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} 286`}
        className={styles.svg}
        role="img"
        aria-label={`A body of mass ${mass} strikes a resting body of mass 1. Afterwards they move at ${result.v1.toFixed(2)} and ${result.v2.toFixed(2)} times the original speed. Total momentum is unchanged.`}
        style={{ overflow: 'hidden' }}
      >
        <line x1={0} x2={W} y1={TRACK} y2={TRACK} className={styles.axis} />
        <g ref={left}>
          <circle cy={TRACK - r1} r={r1} fill="var(--viz-kinetic)" />
          <text y={TRACK - r1 + 6} textAnchor="middle" className={styles.strong}>
            {mass.toFixed(1)}
          </text>
        </g>
        <g ref={right}>
          <circle cy={TRACK - r2} r={r2} fill="var(--viz-potential)" />
          <text y={TRACK - r2 + 6} textAnchor="middle" className={styles.strong}>
            {m2.toFixed(1)}
          </text>
        </g>
        {rows.map((row) => (
          <g key={row.label}>
            <text x={0} y={row.y + 17}>
              {row.label}
            </text>
            {row.parts.map((part, i) => (
              <rect key={i} y={row.y} height="22" {...bar(part.p, part.from)} fill={part.color} />
            ))}
          </g>
        ))}
        <line x1={origin + mass * scale} x2={origin + mass * scale} y1={180} y2={258} stroke="var(--text)" strokeWidth="1.5" strokeDasharray="3 4" />
        <line x1={origin} x2={origin} y1={180} y2={258} className={styles.axis} />
        <text x={origin + mass * scale} y={278} textAnchor="middle" className={styles.strong}>
          Total momentum
        </text>
      </svg>
      <div className={styles.caption}>
        <div className={styles.control}>
          <Slider label="Mass of the striker" value={mass} min={0.4} max={4} step={0.1} onChange={setMass} display={`${mass.toFixed(1)} kg`} />
          <Slider label="Bounciness" value={e} min={0} max={1} step={0.01} onChange={setE} display={e.toFixed(2)} />
        </div>
        <p>
          {showEnergy ? (
            <>
              <strong>{Math.round(kept * 100)}% of the kinetic energy</strong> is still motion. The other {Math.round((1 - kept) * 100)}% became
              heat, sound and bent metal. Momentum lost nothing.
            </>
          ) : (
            <>
              Change either slider. The two bars after the impact always add up to the <strong>one bar before it</strong>.
            </>
          )}
        </p>
      </div>
    </figure>
  );
}
