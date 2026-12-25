import { useState } from 'react';
import styles from './ThirdLaw.module.css';

/** Mean distance from the Sun in astronomical units, and period in years. NASA planetary fact sheet. */
const SOLAR = [
  { name: 'Mercury', a: 0.387, t: 0.241 },
  { name: 'Venus', a: 0.723, t: 0.615 },
  { name: 'Earth', a: 1, t: 1 },
  { name: 'Mars', a: 1.524, t: 1.881 },
  { name: 'Jupiter', a: 5.204, t: 11.86 },
  { name: 'Saturn', a: 9.58, t: 29.4 },
  { name: 'Uranus', a: 19.2, t: 83.7 },
  { name: 'Neptune', a: 30.05, t: 163.7 },
];

const W = 760;
const H = 430;
const LEFT = 64;
const BOTTOM = 44;
const x = (a: number) => LEFT + ((Math.log10(a) + 0.6) / 2.4) * (W - LEFT - 30);
const y = (t: number) => H - BOTTOM - ((Math.log10(t) + 1) / 3.6) * (H - BOTTOM - 16);
const years = (t: number) => (t < 2 ? `${Math.round(t * 365.25)} days` : `${t.toFixed(t < 20 ? 1 : 0)} years`);

/** Kepler's third law on the real Solar System. Both axes are logarithmic. */
export function ThirdLaw() {
  const [active, setActive] = useState(5);
  const planet = SOLAR[active];
  return (
    <figure className={styles.figure}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Distance from the Sun against length of year for the eight planets, on logarithmic scales. All eight sit on one straight line.">
        {[0.1, 1, 10, 100].map((t) => (
          <g key={t}>
            <line x1={LEFT} x2={W - 10} y1={y(t)} y2={y(t)} className={styles.grid} />
            <text x={LEFT - 10} y={y(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {[1, 10].map((a) => (
          <text key={a} x={x(a)} y={H - BOTTOM + 22} textAnchor="middle">
            {a}
          </text>
        ))}
        <text x={LEFT} y={H - 4}>
          Distance, in Earth distances
        </text>
        <text x={LEFT + 8} y={y(100) - 10}>
          Years per lap
        </text>
        <line x1={x(0.3)} y1={y(0.3 ** 1.5)} x2={x(42)} y2={y(42 ** 1.5)} className={styles.law} />
        {SOLAR.map((p, i) => (
          <g
            key={p.name}
            className={styles.dot}
            data-active={i === active}
            tabIndex={0}
            role="img"
            aria-label={`${p.name}: ${p.a} Earth distances, ${years(p.t)} per lap`}
            onPointerEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
          >
            <circle cx={x(p.a)} cy={y(p.t)} r={22} fill="transparent" />
            <circle cx={x(p.a)} cy={y(p.t)} r={7} className={styles.mark} />
            <text x={x(p.a) + 15} y={y(p.t) + 17} className={styles.name}>
              {p.name}
            </text>
          </g>
        ))}
      </svg>
      <figcaption aria-live="polite">
        <strong>{planet.name}</strong>{' '}
        {planet.a === 1 ? 'sets both units: one distance, one year.' : `is ${planet.a} times as far from the Sun as Earth and takes ${years(planet.t)} to go round.`}{' '}
        <span className="math">
          {planet.a}³ = {(planet.a ** 3).toPrecision(3)}, {planet.t}² = {(planet.t ** 2).toPrecision(3)}
        </span>
      </figcaption>
    </figure>
  );
}
