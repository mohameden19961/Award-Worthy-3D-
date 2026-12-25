import { useEffect, useRef, useState } from 'react';
import { Scrub } from '@/components/ui/Scrub';
import { useLoop } from '@/hooks/useLoop';
import { fixed } from '@/lib/format';
import { clamp, damp } from '@/lib/math';
import { useCollisionTelemetry, type EnergySample } from '@/store/telemetry';
import styles from './EnergyChart.module.css';

const WINDOW = 8;
const SERIES = [
  { key: 'heat', label: 'Heat and sound', color: '--viz-heat' },
  { key: 'potential', label: 'Height', color: '--viz-potential' },
  { key: 'kinetic', label: 'Motion', color: '--viz-kinetic' },
] as const;

/** A comfortable round number at or above v. */
const niceCeiling = (v: number) => {
  const power = 10 ** Math.floor(Math.log10(Math.max(v, 1)));
  return ([1, 2, 5, 10].find((m) => m * power >= v) ?? 10) * power;
};

/** The last eight seconds of the experiment's energy, stacked, with a readout for any moment in it. */
export function EnergyChart() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const history = useRef<EnergySample[]>([]);
  /** The inspected moment, as a share of the window. Null follows the present. */
  const hover = useRef<number | null>(null);
  const scale = useRef(50);
  const colors = useRef<string[]>([]);
  const [shown, setShown] = useState<EnergySample>(() => useCollisionTelemetry.getState().now);
  const [inspecting, setInspecting] = useState(false);

  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    colors.current = SERIES.map((s) => style.getPropertyValue(s.color).trim());
    let run = useCollisionTelemetry.getState().run;
    let last = 0;
    return useCollisionTelemetry.subscribe((state) => {
      if (state.run !== run) {
        run = state.run;
        history.current = [];
      }
      const list = history.current;
      if (state.now.t === 0 || (list.length && state.now.t <= list[list.length - 1].t)) return;
      list.push(state.now);
      while (list.length && list[0].t < state.now.t - WINDOW - 0.2) list.shift();
      // The numbers refresh five times a second; the drawing refreshes every frame.
      const clock = performance.now();
      if (hover.current === null && clock - last > 200) {
        last = clock;
        setShown(state.now);
      }
    });
  }, []);

  useLoop(canvas, (_, dt) => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const ratio = Math.min(2, devicePixelRatio);
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (el.width !== Math.round(w * ratio)) {
      el.width = Math.round(w * ratio);
      el.height = Math.round(h * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const list = history.current;
    const end = Math.max(WINDOW, list[list.length - 1]?.t ?? 0);
    const peak = list.reduce((m, s) => Math.max(m, s.kinetic + s.potential + s.heat), 1);
    const top = niceCeiling(peak * 1.04);
    scale.current = dt ? damp(scale.current, top, 6, dt) : top;
    const x = (t: number) => ((t - (end - WINDOW)) / WINDOW) * w;
    const y = (v: number) => h - (v / scale.current) * (h - 14);

    ctx.strokeStyle = 'rgba(244,244,248,.1)';
    ctx.lineWidth = 1;
    for (const f of [0.5, 1]) {
      const line = Math.round(y(top * f)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, line);
      ctx.lineTo(w, line);
      ctx.stroke();
    }

    if (list.length > 1) {
      const base = new Float32Array(list.length);
      SERIES.forEach((series, k) => {
        ctx.beginPath();
        list.forEach((s, i) => ctx.lineTo(x(s.t), y(base[i])));
        for (let i = list.length - 1; i >= 0; i--) {
          base[i] += list[i][series.key];
          ctx.lineTo(x(list[i].t), y(base[i]));
        }
        ctx.closePath();
        ctx.fillStyle = colors.current[k];
        ctx.fill();
        // Two pixels of background keep neighbouring bands apart.
        if (k < SERIES.length - 1) {
          ctx.beginPath();
          list.forEach((s, i) => ctx.lineTo(x(s.t), y(base[i])));
          ctx.strokeStyle = '#08090d';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      });
    }

    ctx.fillStyle = 'rgba(201,204,218,.9)';
    ctx.font = '500 11px "Hanken Grotesk Variable", sans-serif';
    ctx.fillText(`${top.toLocaleString('en')} J`, 0, 10);

    if (hover.current !== null && list.length) {
      const t = end - WINDOW + hover.current * WINDOW;
      const near = list.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
      const px = Math.round(x(near.t)) + 0.5;
      ctx.strokeStyle = '#f4f4f8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, 14);
      ctx.lineTo(px, h);
      ctx.stroke();
      if (near !== shown) setShown(near);
    }
  });

  const inspect = (share: number | null) => {
    hover.current = share;
    setInspecting(share !== null);
  };
  const total = shown.kinetic + shown.potential + shown.heat;
  const reading = `Motion ${fixed(shown.kinetic, 0)}, height ${fixed(shown.potential, 0)}, heat and sound ${fixed(shown.heat, 0)} joules.`;

  return (
    <figure className={styles.chart}>
      <figcaption>
        Where the energy is
        <span>{inspecting ? `at ${shown.t.toFixed(1)} s` : `${fixed(total, 0)} J in all`}</span>
      </figcaption>
      <div className={styles.plot}>
        <canvas ref={canvas} role="img" aria-label={`Stacked chart of the last ${WINDOW} seconds. ${reading}`} />
        <Scrub
          aria-label="Look back along the chart"
          aria-valuetext={`${inspecting ? `At ${shown.t.toFixed(1)} seconds` : 'Now'}. ${reading}`}
          min={0}
          max={1}
          step={1 / (WINDOW * 5)}
          defaultValue={1}
          onChange={(e) => inspect(e.target.value === '1' ? null : Number(e.target.value))}
          onPointerMove={(e) => inspect(clamp(e.nativeEvent.offsetX / e.currentTarget.clientWidth, 0, 1))}
          onPointerLeave={(e) => {
            e.currentTarget.value = '1';
            inspect(null);
          }}
          onBlur={(e) => {
            e.currentTarget.value = '1';
            inspect(null);
          }}
        />
      </div>
      <dl>
        {[...SERIES].reverse().map((s) => (
          <div key={s.key}>
            <dt>
              <i style={{ background: `var(${s.color})` }} aria-hidden="true" />
              {s.label}
            </dt>
            <dd>{fixed(shown[s.key], 0)} J</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
