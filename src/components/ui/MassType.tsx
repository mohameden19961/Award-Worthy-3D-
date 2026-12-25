import { createElement, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { clamp } from '@/lib/math';
import { useApp } from '@/store/app';
import styles from './MassType.module.css';
import { lessMotion } from '@/hooks/useMediaQuery';

/**
 * Type with mass.
 *
 * Every glyph of the display face (Anybody) carries a mass that maps to its width
 * and weight axes. Three rules keep it from being decoration:
 *
 *  1. `fit` solves each line's width axis so the line fills its measure exactly.
 *  2. `profile` gives a line a resting mass distribution across its length.
 *  3. The pointer is a mass too. It fattens nearby glyphs, and the gain is taken
 *     from the rest of the line, so total width is conserved and nothing reflows.
 */
export type MassProfile = (u: number, time: number) => number;

interface Props {
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'div';
  lines: string[];
  /** Accessible text. Defaults to the joined lines. */
  label?: string;
  /** Resting mass across a line, u in 0..1. Values around -1..1. */
  profile?: MassProfile;
  /** Re-evaluate `profile` every frame while on screen. */
  live?: boolean;
  /** Stretch every line to the container's width. */
  fit?: boolean;
  /** Respond to the pointer. */
  reactive?: boolean;
  /** Grow from hairline to full mass once the site is ready. */
  accrete?: boolean;
  width?: number;
  weight?: number;
  /** Width units moved by one unit of mass. */
  range?: number;
  className?: string;
  id?: string;
  decorative?: boolean;
  tabIndex?: number;
}

interface Glyph {
  el: HTMLSpanElement;
  line: number;
  u: number;
  advance: number;
  /** Centre, relative to the container. */
  x: number;
  y: number;
  mass: number;
  written: number;
}

const WEIGHT_PER_MASS = 230;

export function MassType({
  as = 'h2',
  lines,
  label,
  profile,
  live = false,
  fit = false,
  reactive = true,
  accrete = false,
  width = 112,
  weight = 620,
  range = 34,
  className = '',
  id,
  decorative = false,
  tabIndex,
}: Props) {
  const root = useRef<HTMLElement>(null);
  const ready = useApp((s) => s.ready);
  const readyRef = useRef(ready);
  const profileRef = useRef(profile);
  useLayoutEffect(() => {
    readyRef.current = ready;
    profileRef.current = profile;
  });

  const key = lines.join('\n');
  const content = useMemo(
    () =>
      key.split('\n').map((line, l) => (
        <span className={styles.line} data-line={l} key={l}>
          {Array.from(line).map((char, i) => (
            <span data-glyph="" key={i}>
              {char === ' ' ? '\u00a0' : char}
            </span>
          ))}
        </span>
      )),
    [key],
  );

  useEffect(() => {
    const container = root.current;
    if (!container) return;
    const reduced = lessMotion();
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    const lineEls = Array.from(container.querySelectorAll<HTMLElement>('[data-line]'));
    const glyphs: Glyph[] = [];
    lineEls.forEach((lineEl, line) => {
      const els = Array.from(lineEl.querySelectorAll<HTMLSpanElement>('[data-glyph]'));
      els.forEach((el, i) =>
        glyphs.push({ el, line, u: els.length > 1 ? i / (els.length - 1) : 0.5, advance: 1, x: 0, y: 0, mass: 0, written: NaN }),
      );
    });
    const bases = lineEls.map(() => width);
    /** Pixels of line width gained per unit of the width axis. */
    const slopes = lineEls.map(() => 1);
    let available = 0;
    /** Time as the profile sees it. It waits until the line has finished growing, so growth ends at the measured shape. */
    let clock = 0;
    let fontSize = 16;
    let growth = accrete && !reduced ? 0 : 1;
    let started = 0;
    let visible = false;
    let frame = 0;
    let last = 0;
    let disposed = false;
    const pointer = { x: -1e4, y: -1e4, active: 0 };

    const write = (g: Glyph, wdth: number, wght: number) => {
      const signature = Math.round(wdth * 4) * 4000 + Math.round(wght);
      if (signature === g.written) return;
      g.written = signature;
      g.el.style.fontVariationSettings = `'wdth' ${wdth.toFixed(2)}, 'wght' ${wght.toFixed(0)}`;
    };

    /** Resting masses with the advance-weighted mean removed, per line. */
    const restMass = (time: number) => {
      const fn = profileRef.current;
      const raw = glyphs.map((g) => (fn ? fn(g.u, time) : 0));
      for (let l = 0; l < lineEls.length; l++) {
        let sum = 0;
        let total = 0;
        glyphs.forEach((g, i) => {
          if (g.line === l) {
            sum += raw[i] * g.advance;
            total += g.advance;
          }
        });
        const mean = total ? sum / total : 0;
        glyphs.forEach((g, i) => {
          if (g.line === l) raw[i] -= mean;
        });
      }
      return raw;
    };

    const paint = (time: number) => {
      const rest = restMass(time);
      glyphs.forEach((g, i) => {
        const local = clamp(growth * 1.6 - g.u * 0.6, 0, 1);
        const eased = 1 - Math.pow(1 - local, 3);
        const m = rest[i] + g.mass;
        const wdth = clamp(bases[g.line] + m * range, 50, 150);
        const wght = clamp(weight + m * WEIGHT_PER_MASS, 100, 900);
        write(g, 50 + (wdth - 50) * eased, 100 + (wght - 100) * eased);
      });
    };

    /** While they grow, letters stand in their final places, so the line forms without pushing itself along. */
    const hold = (on: boolean) => glyphs.forEach((g) => (g.el.style.width = on ? `${g.advance}px` : ''));

    const measure = () => {
      if (disposed) return;
      hold(false);
      available = container.clientWidth;
      if (!available) return;
      fontSize = parseFloat(getComputedStyle(container).fontSize);
      const savedGrowth = growth;
      growth = 1;
      glyphs.forEach((g) => (g.mass = 0));
      const at = clock;
      if (fit) {
        lineEls.forEach((lineEl, l) => {
          let low = 50;
          let high = 150;
          for (let i = 0; i < 8; i++) {
            bases[l] = (low + high) / 2;
            paint(at);
            if (lineEl.getBoundingClientRect().width > available) high = bases[l];
            else low = bases[l];
          }
          bases[l] = low - 4;
          paint(at);
          const narrow = lineEl.getBoundingClientRect().width;
          bases[l] = low;
          paint(at);
          slopes[l] = Math.max(1, (lineEl.getBoundingClientRect().width - narrow) / 4);
        });
      }
      paint(at);
      const box = container.getBoundingClientRect();
      glyphs.forEach((g) => {
        const r = g.el.getBoundingClientRect();
        g.advance = r.width || 1;
        g.x = r.left + r.width / 2 - box.left;
        g.y = r.top + r.height / 2 - box.top;
      });
      growth = savedGrowth;
      hold(growth < 1);
      paint(at);
      container.dataset.measured = 'true';
      wake();
    };

    const tick = (now: number) => {
      frame = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      let busy = live && !reduced;

      if (growth < 1 && readyRef.current) {
        started ||= now;
        growth = clamp((now - started) / 1300, 0, 1);
        if (growth === 1) hold(false);
        busy = true;
      } else if (growth < 1) busy = true;

      const wanted = reactive && pointer.active ? 1 : 0;
      const box = wanted ? container.getBoundingClientRect() : null;
      const targets = glyphs.map((g) => {
        if (!box) return 0;
        const dx = (pointer.x - box.left - g.x) / (fontSize * 1.05);
        const dy = (pointer.y - box.top - g.y) / (fontSize * 0.8);
        return 1.5 * Math.exp(-(dx * dx) / 2 - (dy * dy) / 2);
      });
      for (let l = 0; l < lineEls.length; l++) {
        let sum = 0;
        let total = 0;
        glyphs.forEach((g, i) => {
          if (g.line === l) {
            sum += targets[i] * g.advance;
            total += g.advance;
          }
        });
        const mean = total ? sum / total : 0;
        glyphs.forEach((g, i) => {
          if (g.line !== l) return;
          const target = targets[i] - mean;
          g.mass += (target - g.mass) * (1 - Math.exp(-11 * dt));
          if (Math.abs(target - g.mass) > 0.004) busy = true;
          else g.mass = target;
        });
      }
      if (growth === 1) clock += dt;
      paint(clock);
      // Glyphs that reach the end of an axis stop trading width, so a moving line drifts off its
      // measure. Read it back and correct. Layout is due this frame anyway, so the read costs little.
      if (fit && live && !reduced && growth === 1) {
        lineEls.forEach((lineEl, l) => {
          bases[l] = clamp(bases[l] + (0.35 * (available - lineEl.offsetWidth)) / slopes[l], 50, 150);
        });
      }
      if (busy && visible) frame = requestAnimationFrame(tick);
      else last = 0;
    };

    const wake = () => {
      if (!frame && visible && !disposed) frame = requestAnimationFrame(tick);
    };

    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      const box = container.getBoundingClientRect();
      const reach = fontSize * 2.2;
      const near =
        event.clientX > box.left - reach && event.clientX < box.right + reach && event.clientY > box.top - reach && event.clientY < box.bottom + reach;
      if (near || pointer.active) {
        pointer.active = near ? 1 : 0;
        wake();
      }
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
    });
    io.observe(container);

    let lastWidth = 0;
    const ro = new ResizeObserver(() => {
      if (Math.abs(container.clientWidth - lastWidth) < 1) return;
      lastWidth = container.clientWidth;
      measure();
    });
    ro.observe(container);
    document.fonts.load("600 40px 'Anybody Variable'").then(measure, measure);

    const listen = reactive && fine && !reduced;
    if (listen) window.addEventListener('pointermove', onPointer, { passive: true });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
      if (listen) window.removeEventListener('pointermove', onPointer);
    };
  }, [key, fit, live, reactive, accrete, width, weight, range]);

  return createElement(
    as,
    { ref: root, id, tabIndex, className: `${styles.root} ${fit ? styles.fit : ''} ${className}`, 'aria-hidden': decorative || undefined },
    decorative ? null : <span className="sr-only">{label ?? lines.join(' ')}</span>,
    <span aria-hidden="true" className={styles.lines}>
      {content}
    </span>,
  );
}

/** A single dense point at `center`, falling away with distance. */
export const well =
  (center: number, spread = 0.22, depth = 1): MassProfile =>
  (u) =>
    depth * Math.exp(-((u - center) ** 2) / (2 * spread * spread));

/** Mass that increases steadily along the line. */
export const ramp =
  (from = -0.9, to = 0.9): MassProfile =>
  (u) =>
    from + (to - from) * u;
