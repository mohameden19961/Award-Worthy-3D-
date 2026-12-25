import { useRef, useState } from 'react';
import { Slider } from '@/components/ui/Slider';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { useLoop } from '@/hooks/useLoop';
import styles from './Diagram.module.css';

const W = 720;
const H = 400;
const TOP = 36;
const FLOOR = 372;
const FALL = 1.5; // seconds from release to floor
const FLASHES = 7;
const X0 = 64;

const drop = (t: number) => TOP + (FLOOR - TOP - 12) * (t / FALL) ** 2;

/**
 * A strobe photograph: one ball dropped, one thrown sideways, one flash per interval.
 * Rows line up because sideways motion has no effect on the fall.
 */
export function FreeFall() {
  const [speed, setSpeed] = useState(0.7);
  const reduced = useReducedMotion();
  const svg = useRef<SVGSVGElement>(null);
  const a = useRef<SVGCircleElement>(null);
  const b = useRef<SVGCircleElement>(null);
  const reach = 160 + speed * 430;
  const xAt = (t: number) => X0 + reach * (t / FALL);
  const times = Array.from({ length: FLASHES }, (_, i) => (i / (FLASHES - 1)) * FALL);

  useLoop(
    svg,
    (time) => {
      const t = Math.min(FALL, time % (FALL + 1.1));
      a.current?.setAttribute('cy', String(drop(t)));
      b.current?.setAttribute('cy', String(drop(t)));
      b.current?.setAttribute('cx', String(xAt(t)));
      svg.current?.querySelectorAll<SVGElement>('[data-t]').forEach((el) => {
        el.style.opacity = Number(el.dataset.t) <= t + 0.01 || reduced ? '1' : '0.12';
      });
    },
    !reduced,
  );

  return (
    <figure className={styles.figure}>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-label="Strobe image of two falling balls. One drops straight down, the other is thrown sideways. At every flash they are at the same height.">
        <line x1={0} x2={W} y1={FLOOR} y2={FLOOR} className={styles.axis} />
        {times.map((t, i) => (
          <g key={i} data-t={t}>
            <line x1={X0} x2={xAt(t)} y1={drop(t)} y2={drop(t)} className={styles.faint} />
            <circle cx={X0} cy={drop(t)} r="9" fill="none" stroke="var(--text-soft)" strokeWidth="1.5" opacity="0.7" />
            <circle cx={xAt(t)} cy={drop(t)} r="9" fill="none" stroke="var(--secondary)" strokeWidth="1.5" opacity="0.8" />
          </g>
        ))}
        {[1, 2, 3, 4, 5].map((i) => (
          <text key={i} x={16} y={(drop(times[i]) + drop(times[i + 1])) / 2 + 5} textAnchor="middle">
            {2 * i + 1}
          </text>
        ))}
        <circle ref={a} cx={X0} cy={TOP} r="11" className={styles.body} />
        <circle ref={b} cx={X0} cy={TOP} r="11" fill="var(--secondary)" />
      </svg>
      <div className={styles.caption}>
        <div className={styles.control}>
          <Slider label="Sideways speed" value={speed} min={0} max={1} step={0.01} onChange={setSpeed} display={`${(speed * 6 + 2).toFixed(1)} m/s`} />
        </div>
        <p>
          Each gap is an odd number of steps: <strong>1, 3, 5, 7</strong>. Throw as hard as you like. Both still land together.
        </p>
      </div>
    </figure>
  );
}
