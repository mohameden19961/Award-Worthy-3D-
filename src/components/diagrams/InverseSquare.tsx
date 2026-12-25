import { useRef, useState } from 'react';
import { Slider } from '@/components/ui/Slider';
import { clamp } from '@/lib/math';
import styles from './Diagram.module.css';

const W = 720;
const H = 380;
const CX = 90;
const AXIS_Y = 120;
/** One unit of distance, in SVG units. */
const UNIT = 150;
const BASE = 340;
const CURVE_H = 150;

const x = (r: number) => CX + r * UNIT;
const curve = Array.from({ length: 80 }, (_, i) => {
  const r = 1 + (i / 79) * 3;
  return `${i ? 'L' : 'M'}${x(r).toFixed(1)} ${(BASE - CURVE_H / (r * r)).toFixed(1)}`;
}).join(' ');

/** Drag the small mass away and watch the pull fall with the square of distance. */
export function InverseSquare() {
  const [r, setR] = useState(1.6);
  const svg = useRef<SVGSVGElement>(null);
  const force = 1 / (r * r);
  const arrow = 24 + force * 96;
  const times = r === 1 ? 'Full pull' : `${(force * 100).toFixed(0)}% of the pull`;

  const drag = (clientX: number) => {
    const box = svg.current!.getBoundingClientRect();
    setR(Math.round(clamp((((clientX - box.left) / box.width) * W - CX) / UNIT, 1, 4) * 100) / 100);
  };

  return (
    <figure className={styles.figure}>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-label={`At ${r.toFixed(1)} units of distance, gravity has ${(force * 100).toFixed(0)} percent of its strength at one unit.`}>
        {[1.35, 1.8, 2.3].map((k) => (
          <circle key={k} cx={CX} cy={AXIS_Y} r={52 * k} className={styles.faint} />
        ))}
        <line x1={CX} x2={W - 10} y1={AXIS_Y} y2={AXIS_Y} className={styles.faint} strokeDasharray="2 7" />
        <circle cx={CX} cy={AXIS_Y} r="52" fill="var(--primary)" />
        <text x={CX} y={AXIS_Y + 7} textAnchor="middle" className={styles.mathText} style={{ fill: 'var(--bg)' }}>
          M
        </text>

        {/* Curve of force against distance, sharing the same horizontal scale. */}
        <line x1={x(1)} x2={x(4)} y1={BASE} y2={BASE} className={styles.axis} />
        {[1, 2, 3, 4].map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={BASE} y2={BASE + 6} className={styles.axis} />
            <text x={x(t)} y={BASE + 26} textAnchor="middle">
              {t === 1 ? 'r' : `${t}r`}
            </text>
          </g>
        ))}
        <path d={`${curve} L${x(4)} ${BASE} L${x(1)} ${BASE} Z`} fill="var(--primary)" opacity="0.1" />
        <path d={curve} fill="none" stroke="var(--primary)" strokeWidth="2" />
        <line x1={x(r)} x2={x(r)} y1={AXIS_Y + 20} y2={BASE - CURVE_H * force} className={styles.axis} strokeDasharray="3 5" />
        <circle cx={x(r)} cy={BASE - CURVE_H * force} r="6" fill="var(--text)" stroke="var(--bg)" strokeWidth="3" />

        <g stroke="var(--secondary)" strokeWidth="3" fill="none" strokeLinecap="round">
          <line x1={x(r) - 18} x2={x(r) - 18 - arrow} y1={AXIS_Y} y2={AXIS_Y} />
          <path d={`M${x(r) - 18 - arrow + 9} ${AXIS_Y - 7} l-9 7 l9 7`} strokeLinejoin="round" />
        </g>
        <g
          className={styles.handle}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag(e.clientX);
          }}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && drag(e.clientX)}
          style={{ touchAction: 'none' }}
        >
          <circle cx={x(r)} cy={AXIS_Y} r="34" fill="transparent" />
          <circle cx={x(r)} cy={AXIS_Y} r="14" className={styles.body} />
        </g>
        <text x={x(r)} y={AXIS_Y - 28} textAnchor="middle" className={styles.strong}>
          {times}
        </text>
      </svg>
      <div className={styles.caption}>
        <div className={styles.control}>
          <Slider label="Distance between centres" value={r} min={1} max={4} step={0.01} onChange={setR} display={`${r.toFixed(2)} r`} />
        </div>
        <p>
          Double the distance and the pull drops to a quarter. It never reaches <strong>zero</strong>, however far you go.
        </p>
      </div>
    </figure>
  );
}
