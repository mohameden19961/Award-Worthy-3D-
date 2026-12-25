import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ChevronLeft, ChevronRight, Minus, Orbit, Plus, RotateCcwSquare, RotateCwSquare } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CanvasScene } from '@/components/three/CanvasScene';
import { ButtonLink } from '@/components/ui/Button';
import { TransitionLink } from '@/components/layout/PageTransition';
import { MassType } from '@/components/ui/MassType';
import { escapeVelocity, fallOneMetre, formatEscape, formatGravity, surfaceGravity, UNIVERSE, type CelestialObject, type ObjectId } from '@/data/universe';
import { useAddress } from '@/hooks/useAddress';
import { useHotkeys } from '@/hooks/useHotkeys';
import { useIsCompact, useMediaQuery, useReducedMotion } from '@/hooks/useMediaQuery';
import { duration } from '@/lib/format';
import { clamp } from '@/lib/math';
import { UniverseScene } from '@/scenes';
import type { UniverseHandle } from '@/scenes/UniverseScene';
import { asset } from '@/lib/asset';
import { useApp } from '@/store/app';
import styles from './Universe.module.css';

const isObject = (v: string | null): v is ObjectId => UNIVERSE.some((o) => o.id === v);
const flat = () => 1;

/** Names get heavier with the pull they stand for: light and wide on the Moon, dense by the pulsar. */
function heft(object: CelestialObject) {
  const g = surfaceGravity(object);
  const t = g ? clamp((Math.log10(g) - 0.2) / 6.5, 0, 1) : 1;
  return { width: 116 - t * 34, weight: 300 + t * 560 };
}

/** A ball dropped one metre, in real time. Beyond the Sun it is over before a screen can draw it. */
function OneMetreDrop({ object }: { object: CelestialObject }) {
  const ball = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const time = fallOneMetre(object);

  useEffect(() => {
    const el = ball.current;
    if (!el || !time || reduced) return;
    const frames = Array.from({ length: 21 }, (_, i) => ({ transform: `translateY(${(i / 20) ** 2 * 56}px)`, offset: i / 20 }));
    const drop = () => el.animate(frames, { duration: Math.max(1, time * 1000), fill: 'forwards' });
    const start = window.setTimeout(drop, 1400);
    const timer = window.setInterval(drop, 3600);
    return () => {
      clearTimeout(start);
      clearInterval(timer);
      el.getAnimations().forEach((a) => a.cancel());
    };
  }, [time, reduced]);

  if (!time) return null;
  return (
    <div className={styles.drop}>
      <div className={styles.dropTrack} aria-hidden="true">
        <span ref={ball} style={reduced ? { transform: 'translateY(56px)' } : undefined} />
      </div>
      <p>
        <strong>{duration(time)}</strong>
        {time > 0.03 ? 'to fall one metre, shown in real time' : 'to fall one metre. Too quick for any screen to show'}
      </p>
    </div>
  );
}

function ObjectPanel({ object }: { object: CelestialObject }) {
  const { width, weight } = heft(object);
  return (
    <motion.div className={styles.object} initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 26 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
      <p className={styles.kind}>{object.kind}</p>
      <MassType key={object.id} as="h2" lines={[object.name.toUpperCase()]} label={object.name} profile={flat} accrete width={width} weight={weight} range={0} className={styles.name} />
      <p className={styles.summary}>{object.summary}</p>
      <dl className={styles.facts}>
        <div>
          <dt>Surface gravity</dt>
          <dd>{formatGravity(surfaceGravity(object))}</dd>
        </div>
        <div>
          <dt>Escape speed</dt>
          <dd>{formatEscape(escapeVelocity(object))}</dd>
        </div>
        <div>
          <dt>Mass</dt>
          <dd>{object.massLabel}</dd>
        </div>
        <div>
          <dt>Radius</dt>
          <dd>{object.radiusLabel}</dd>
        </div>
        <div>
          <dt>Distance</dt>
          <dd>{object.away}</dd>
        </div>
      </dl>
      <OneMetreDrop object={object} />
      <p className={styles.remember}>{object.remember}</p>
      {object.caveat && <p className={styles.caveat}>{object.caveat}</p>}
    </motion.div>
  );
}

export default function Universe() {
  const [params] = useSearchParams();
  const compact = useIsCompact();
  const low = useMediaQuery('(max-height: 540px)');
  const webgl = useApp((s) => s.webgl);
  const scene = useRef<UniverseHandle>(null);
  const [selected, setSelected] = useState<ObjectId | null>(() => {
    const v = params.get('object');
    return isObject(v) ? v : null;
  });
  useAddress({ object: selected ?? undefined });
  const index = UNIVERSE.findIndex((o) => o.id === selected);
  const object = index < 0 ? null : UNIVERSE[index];
  const step = (by: number) => setSelected(UNIVERSE[index < 0 ? (by > 0 ? 0 : UNIVERSE.length - 1) : (index + by + UNIVERSE.length) % UNIVERSE.length].id);

  useHotkeys({
    arrowright: () => step(1),
    arrowleft: () => step(-1),
    escape: () => setSelected(null),
    '0': () => setSelected(null),
    '+': () => scene.current?.zoom(1.25),
    '=': () => scene.current?.zoom(1.25),
    '-': () => scene.current?.zoom(1 / 1.25),
    ...Object.fromEntries(UNIVERSE.map((o, i) => [String(i + 1), () => setSelected(o.id)])),
  });

  const rows = useMemo(
    () =>
      UNIVERSE.map((o) => {
        const fall = fallOneMetre(o);
        return { o, gravity: formatGravity(surfaceGravity(o)), escape: formatEscape(escapeVelocity(o)), fall: fall ? duration(fall) : 'Does not apply' };
      }),
    [],
  );

  return (
    <>
      <section className={styles.stage} aria-label="Planetarium">
        <div className={styles.scene}>
          <CanvasScene
            cursor
            touch="scene"
            keepAlive
            shadows={false}
            camera={{ fov: 40, position: [-6, 9, 62], near: 0.08, far: 900 }}
            label={object ? `${object.name}, a ${object.kind.toLowerCase()}, seen up close.` : 'Nine celestial objects on one path, from the Moon to the Andromeda galaxy.'}
            poster={asset('renders/universe.webp')}
          >
            <UniverseScene ref={scene} selected={selected} panel={compact && !low ? 'below' : 'side'} onSelect={setSelected} />
          </CanvasScene>
        </div>

        {/* The object's name takes the title's place on screen, not in the outline of the page. */}
        {object && <h1 className="sr-only">Universe</h1>}
        {/* On small screens the panel scrolls, so the keyboard has to be able to reach it. */}
        <div className={styles.panel} data-open={Boolean(object)} {...(compact && object && { tabIndex: 0, role: 'region', 'aria-label': `About ${object.name}` })}>
          <AnimatePresence mode="wait" initial={false}>
            {object ? (
              <ObjectPanel key={object.id} object={object} />
            ) : (
              <motion.div key="intro" className={styles.intro} initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 26 }} transition={{ duration: 0.45 }}>
                <MassType as="h1" lines={['UNIVERSE']} label="Universe" profile={(u) => u} accrete width={104} weight={620} range={40} className={styles.title} />
                <p>Nine objects in order of the pull at their surface, from a place where you could jump over a car to one that light cannot leave.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <nav className={styles.stops} aria-label="Objects">
          <button type="button" className={styles.step} onClick={() => step(-1)} aria-label="Previous object">
            <ChevronLeft size={20} />
          </button>
          <ol>
            {UNIVERSE.map((o, i) => (
              <li key={o.id} data-past={index >= 0 && i <= index}>
                <button type="button" aria-current={o.id === selected ? 'true' : undefined} onClick={() => setSelected(o.id)}>
                  <i aria-hidden="true" />
                  <span>{o.name}</span>
                </button>
              </li>
            ))}
          </ol>
          <p className={styles.counter} aria-live="polite">
            {object ? object.name : 'All nine'}
          </p>
          <button type="button" className={styles.step} onClick={() => step(1)} aria-label="Next object">
            <ChevronRight size={20} />
          </button>
        </nav>

        {webgl && (
          <div className={styles.tools}>
            <button type="button" onClick={() => setSelected(null)} aria-disabled={!object || undefined} aria-label="See all nine objects" title="See all nine">
              <Orbit size={18} />
            </button>
            <button type="button" onClick={() => scene.current?.turn(-Math.PI / 8)} aria-label="Turn left" title="Turn left">
              <RotateCwSquare size={18} />
            </button>
            <button type="button" onClick={() => scene.current?.turn(Math.PI / 8)} aria-label="Turn right" title="Turn right">
              <RotateCcwSquare size={18} />
            </button>
            <button type="button" onClick={() => scene.current?.zoom(1.35)} aria-label="Zoom in">
              <Plus size={18} />
            </button>
            <button type="button" onClick={() => scene.current?.zoom(1 / 1.35)} aria-label="Zoom out">
              <Minus size={18} />
            </button>
          </div>
        )}

        <TransitionLink to="/universe#compare" className={styles.compare}>
          Compare all nine <ArrowDown size={16} aria-hidden="true" />
        </TransitionLink>
      </section>

      <section id="compare" className={`wrap ${styles.table}`} aria-labelledby="compare-title">
        <h2 id="compare-title">The same metre, nine times</h2>
        <p className={styles.tableIntro}>
          Gravity at a surface depends on two things: how much matter there is, and how close you can get to its centre. Sirius B has the mass
          of the Sun and the size of a planet. That difference in closeness alone makes its pull fifteen thousand times stronger.
        </p>
        <div className={styles.scroller} tabIndex={0} role="region" aria-label="Comparison table, scrolls sideways on small screens">
          <table>
            <thead>
              <tr>
                <th scope="col">Object</th>
                <th scope="col">Mass</th>
                <th scope="col">Radius</th>
                <th scope="col">Surface gravity</th>
                <th scope="col">Escape speed</th>
                <th scope="col">Time to fall 1 m</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ o, gravity, escape, fall }) => (
                <tr key={o.id}>
                  <th scope="row">
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(o.id);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      {o.name}
                    </button>
                  </th>
                  <td>{o.massLabel}</td>
                  <td>{o.radiusLabel}</td>
                  <td>{gravity}</td>
                  <td>{escape}</td>
                  <td>{fall}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={styles.after}>
          <p>
            Gravity, escape speed and fall time are worked out here from each object’s mass and radius with Newton’s formulas. For the pulsar and
            the black hole that is only a guide, since general relativity takes over. Sizes and distances in the planetarium are not to scale.
          </p>
          <ButtonLink to="/experiments/orbits">Build your own system</ButtonLink>
        </div>
      </section>
    </>
  );
}
