import { useRef, useState } from 'react';
import { Slider } from '@/components/ui/Slider';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { useLoop } from '@/hooks/useLoop';
import styles from './Diagram.module.css';

const W = 720;
const H = 380;
const PX = W / 2;
const PY = 18;
const L = 300;
const G = 9.81;
const LENGTH = 2.4; // metres, for the period

/** Integrates θ'' = -(g/L) sin θ and shows where the energy sits at each instant. */
export function Pendulum() {
  const [release, setRelease] = useState(52);
  const reduced = useReducedMotion();
  const svg = useRef<SVGSVGElement>(null);
  const rod = useRef<SVGLineElement>(null);
  const bob = useRef<SVGCircleElement>(null);
  const kinetic = useRef<HTMLSpanElement>(null);
  const potential = useRef<HTMLSpanElement>(null);
  const state = useRef({ theta: (52 * Math.PI) / 180, omega: 0 });

  const draw = () => {
    const { theta, omega } = state.current;
    const x = PX + Math.sin(theta) * L;
    const y = PY + Math.cos(theta) * L;
    rod.current?.setAttribute('x2', String(x));
    rod.current?.setAttribute('y2', String(y));
    bob.current?.setAttribute('cx', String(x));
    bob.current?.setAttribute('cy', String(y));
    const pe = G * LENGTH * (1 - Math.cos(theta));
    const ke = 0.5 * (LENGTH * omega) ** 2;
    const total = Math.max(pe + ke, 1e-6);
    if (kinetic.current) kinetic.current.style.width = `calc(${(ke / total) * 100}% - 1px)`;
    if (potential.current) potential.current.style.width = `calc(${(pe / total) * 100}% - 1px)`;
  };

  useLoop(
    svg,
    (_, dt) => {
      const s = state.current;
      const steps = 8;
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        s.omega -= (G / LENGTH) * Math.sin(s.theta) * h;
        s.theta += s.omega * h;
      }
      draw();
    },
    !reduced,
  );

  const change = (degrees: number) => {
    setRelease(degrees);
    state.current = { theta: (degrees * Math.PI) / 180, omega: 0 };
    draw();
  };

  const rad = (release * Math.PI) / 180;
  const ax = Math.sin(rad) * L;
  const ay = PY + Math.cos(rad) * L;
  const start = Math.sin((52 * Math.PI) / 180) * L;

  return (
    <figure className={styles.figure}>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-label="A swinging pendulum. Its energy moves between height and speed while the total stays the same.">
        <path d={`M${PX - ax} ${ay} A${L} ${L} 0 0 0 ${PX + ax} ${ay}`} className={styles.faint} />
        <line x1={PX - ax - 40} x2={PX + ax + 40} y1={ay} y2={ay} className={styles.faint} strokeDasharray="2 7" />
        <line x1={PX - 34} x2={PX + 34} y1={PY} y2={PY} className={styles.axis} />
        <line ref={rod} x1={PX} y1={PY} x2={PX + start} y2={PY + Math.cos((52 * Math.PI) / 180) * L} className={styles.axis} />
        <circle ref={bob} cx={PX + start} cy={PY + Math.cos((52 * Math.PI) / 180) * L} r="26" className={styles.body} />
      </svg>
      <div className={styles.energyBar} aria-hidden="true">
        <span ref={kinetic} style={{ width: 'calc(0% - 1px)', background: 'var(--viz-kinetic)' }} />
        <span ref={potential} style={{ width: 'calc(100% - 1px)', background: 'var(--viz-potential)' }} />
      </div>
      <div className={styles.legend}>
        <span>
          <i style={{ background: 'var(--viz-kinetic)' }} />
          Kinetic, from speed
        </span>
        <span>
          <i style={{ background: 'var(--viz-potential)' }} />
          Potential, from height
        </span>
      </div>
      <div className={styles.caption}>
        <div className={styles.control}>
          <Slider label="Release angle" value={release} min={8} max={80} step={1} onChange={change} display={`${release}°`} />
        </div>
        <p>
          The bar divides differently at every instant. Its <strong>length never changes</strong>, and the bob never climbs past the line it
          fell from.
        </p>
      </div>
    </figure>
  );
}
