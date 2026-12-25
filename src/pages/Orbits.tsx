import { ChartPie, Rocket, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ThirdLaw } from '@/components/diagrams/ThirdLaw';
import { Explain, LabLayout, Readout } from '@/components/labs/LabLayout';
import { ViewButtons } from '@/components/labs/ViewButtons';
import { CanvasScene } from '@/components/three/CanvasScene';
import { Button } from '@/components/ui/Button';
import { well } from '@/components/ui/MassType';
import { Segmented } from '@/components/ui/Segmented';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { useAddress } from '@/hooks/useAddress';
import { useHotkeys } from '@/hooks/useHotkeys';
import { useNotice } from '@/hooks/useNotice';
import { fixed, listOf } from '@/lib/format';
import { clamp } from '@/lib/math';
import { buildSystem, createProbe, describeOrbit, ESCAPE_RATIO, launchState, PLANETS, STAR_MU, type OrbitBody } from '@/physics/orbitSystem';
import type { Vec3 } from '@/physics/vec';
import { OrbitsLabScene } from '@/scenes';
import type { OrbitsLabHandle, OrbitView } from '@/scenes/OrbitsLabScene';
import { useOrbitTelemetry } from '@/store/telemetry';
import { asset } from '@/lib/asset';
import styles from './Orbits.module.css';

const profile = well(0.12, 0.2, 1);
const MAX_PROBES = 8;
const SPEED = [0.3, 1.6] as const;

const VIEWS: ReadonlyArray<{ value: OrbitView; label: string }> = [
  { value: 'free', label: 'Free' },
  { value: 'top', label: 'Above' },
  { value: 'edge', label: 'Edge on' },
  { value: 'ride', label: 'Ride along' },
];

function SelectedReadouts({ id }: { id: string }) {
  const reading = useOrbitTelemetry((s) => s.readings[id]);
  const live = reading && reading.state !== 'fell' && reading.state !== 'gone' ? reading : undefined;
  // Without gravity there is no circular speed to compare with and no conic section to measure.
  const show = (value: number | undefined, digits: (v: number) => string) => (value === undefined || !Number.isFinite(value) ? '–' : digits(value));
  const two = (v: number) => v.toFixed(2);
  return (
    <dl className={styles.readings}>
      <Readout label="Distance" value={show(live?.distance, fixed)} unit="star radii" />
      <Readout label="Speed" value={show(live?.ratio, two)} unit="× circular" />
      <Readout label="Eccentricity" value={show(live?.eccentricity, two)} />
      <Readout label="Lap time" value={show(live?.period, fixed)} unit={Number.isFinite(live?.period) ? 's' : 'none'} />
    </dl>
  );
}

/** One row per body: pick it, and see at a glance what its path is doing. */
function BodyList({ bodies, selected, onSelect, onRemove }: { bodies: OrbitBody[]; selected: string; onSelect: (id: string) => void; onRemove: (id: string) => void }) {
  const readings = useOrbitTelemetry((s) => s.readings);
  return (
    <ul className={styles.bodies}>
      {bodies.map((b) => {
        const r = readings[b.id];
        const path = !r ? '' : r.state === 'fell' ? 'Fell into the star' : r.state === 'gone' ? 'Left for good' : describeOrbit(r.eccentricity, r.state === 'bound', r.periapsis, r.inbound);
        return (
          <li key={b.id}>
            <button type="button" aria-pressed={b.id === selected} onClick={() => onSelect(b.id)}>
              <i style={{ background: b.color }} aria-hidden="true" />
              <span>{b.name}</span>
              <small>{path}</small>
            </button>
            {!b.look && (
              <button type="button" className={styles.remove} aria-label={`Remove ${b.name}`} onClick={() => onRemove(b.id)}>
                <X size={14} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Wedges() {
  const areas = useOrbitTelemetry((s) => s.areas);
  return (
    <p className={styles.note}>
      {areas.length < 2 ? 'Measuring. Each wedge takes one twelfth of a lap.' : `Last wedges: ${areas.map((a) => a.toFixed(2)).join(', ')} square star radii.`}
    </p>
  );
}

export default function Orbits() {
  const [params] = useSearchParams();
  const scene = useRef<OrbitsLabHandle>(null);

  const [ratio, setRatio] = useState(() => clamp(Number(params.get('speed')) || 1, SPEED[0], SPEED[1]));
  const [pull, setPull] = useState(1);
  const [rate, setRate] = useState(1);
  const [run, setRun] = useState(0);
  const [bodies, setBodies] = useState<OrbitBody[]>(() => buildSystem(STAR_MU, ratio));
  const [selected, setSelected] = useState('vesper');
  const [scope, setScope] = useState<'all' | 'one'>('all');
  const [paused, setPaused] = useState(false);
  const [areas, setAreas] = useState(params.get('areas') === '1');
  const [mutual, setMutual] = useState(false);
  const [view, setView] = useState<OrbitView>('free');
  const [aiming, setAiming] = useState(false);

  const { notice, say, clear } = useNotice();
  const [spoken, setSpoken] = useState('');
  useAddress({ speed: ratio === 1 ? undefined : String(ratio), areas: areas ? '1' : undefined });

  const mu = STAR_MU * pull;
  const current = bodies.find((b) => b.id === selected) ?? bodies[0];
  const planet = PLANETS.find((p) => p.id === current.id);
  const probes = bodies.filter((b) => !b.look).length;
  const full = probes >= MAX_PROBES;

  useEffect(() => useOrbitTelemetry.setState({ readings: {}, areas: [] }), []);

  // A change of speed can doom several bodies within a second. They share one message.
  const lost = useRef<{ fell: string[]; gone: string[]; since: number }>({ fell: [], gone: [], since: 0 });

  const reset = () => {
    setBodies(buildSystem(mu, ratio));
    if (!planet) setSelected('vesper');
    setPaused(false);
    setAiming(false);
    clear();
    lost.current.since = 0;
    setRun((n) => n + 1);
  };
  const report = useCallback(
    (body: OrbitBody, state: 'fell' | 'gone') => {
      const now = performance.now();
      if (now - lost.current.since > 4000) lost.current = { fell: [], gone: [], since: now };
      lost.current[state].push(body.name);
      const { fell, gone } = lost.current;
      say([fell.length ? `${listOf(fell)} fell into the star.` : '', gone.length ? `${listOf(gone)} left for good.` : ''].filter(Boolean).join(' '));
      if (body.look) return;
      setBodies((list) => list.filter((b) => b.id !== body.id));
      setSelected((s) => (s === body.id ? 'vesper' : s));
    },
    [say],
  );
  const changeSpeed = (value: number) => {
    setRatio(value);
    scene.current?.setSpeed(value, scope === 'one' ? current.id : null);
  };
  const remove = (id: string) => {
    const index = bodies.findIndex((b) => b.id === id);
    const back = { ...bodies[index], ...scene.current?.motion(id) };
    setBodies((list) => list.filter((b) => b.id !== id));
    setSelected((s) => (s === id ? 'vesper' : s));
    say(`${back.name} removed.`, {
      label: 'Undo',
      run: () => {
        setBodies((list) => (list.length < PLANETS.length + MAX_PROBES ? [...list.slice(0, index), back, ...list.slice(index)] : list));
        setSelected(id);
        clear();
      },
    });
  };
  const launch = (position: Vec3, velocity: Vec3) => {
    if (full) return;
    const probe = createProbe({ ...position }, { ...velocity });
    setBodies((list) => [...list, probe]);
    setSelected(probe.id);
    setSpoken(`${probe.name} launched.`);
    setAiming(false);
    setPaused(false);
  };
  /** The keyboard's way to launch: same speed slider, a spot nobody is using. */
  const launchHere = () => {
    const state = launchState(8.8, probes * 2.1 + 0.4, 0.12, mu, ratio);
    launch(state.position, state.velocity);
  };
  const cycle = (step: number) => {
    const i = bodies.findIndex((b) => b.id === selected);
    const to = bodies[(i + step + bodies.length) % bodies.length];
    setSelected(to.id);
    setSpoken(`${to.name} picked.`);
  };

  useHotkeys({
    ' ': () => setPaused((v) => !v),
    r: reset,
    n: () => !full && setAiming((v) => !v),
    enter: () => !full && launchHere(),
    escape: () => setAiming(false),
    e: () => setAreas((v) => !v),
    delete: () => !planet && remove(current.id),
    backspace: () => !planet && remove(current.id),
    u: () => notice?.action?.run(),
    '[': () => cycle(-1),
    ']': () => cycle(1),
    '1': () => setView('free'),
    '2': () => setView('top'),
    '3': () => setView('edge'),
    '4': () => setView('ride'),
    '+': () => scene.current?.zoom(1.25),
    '=': () => scene.current?.zoom(1.25),
    '-': () => scene.current?.zoom(1 / 1.25),
  });

  const speedNote = useMemo(() => {
    if (ratio >= ESCAPE_RATIO) return 'Fast enough to leave and never come back.';
    if (ratio > 1.02) return 'Faster than a circle needs, so the path swings outward.';
    if (ratio >= 0.98) return 'Exactly fast enough to keep missing.';
    if (ratio > 0.62) return 'Too slow for a circle, so the path dips toward the star.';
    return 'Much too slow. The inner planets will hit the star.';
  }, [ratio]);

  return (
    <LabLayout
      id="orbits"
      profile={profile}
      paused={paused}
      onTogglePause={() => setPaused((v) => !v)}
      onReset={reset}
      notice={notice}
      spoken={spoken}
      status={`${PLANETS.length} planets${probes ? `, ${probes} ${probes === 1 ? 'probe' : 'probes'}` : ''}`}
      actions={[
        { label: full ? 'Eight probes is the limit' : aiming ? 'Cancel launch' : 'Launch a probe', icon: aiming ? X : Rocket, onClick: () => setAiming((v) => !v), pressed: aiming, disabled: full && !aiming },
        { label: 'Equal areas', icon: ChartPie, onClick: () => setAreas((v) => !v), pressed: areas },
      ]}
      readouts={
        <>
          <p className={styles.current}>
            <strong>{current.name}</strong> {planet ? planet.note : 'Launched by you.'}
          </p>
          <SelectedReadouts id={current.id} />
        </>
      }
      hint={aiming ? 'Press anywhere to place the probe, drag to set its velocity, let go to launch. The line is the orbit it will follow.' : 'Click a planet to follow its numbers. Drag to look around, pinch to zoom.'}
      shortcuts={[
        ['Space', 'Pause or resume'],
        ['R', 'Reset'],
        ['N', 'Aim a probe'],
        ['Enter', 'Launch a probe at the chosen speed'],
        ['E', 'Equal areas'],
        ['[ ]', 'Pick a planet or probe'],
        ['Delete', 'Remove the picked probe'],
        ['U', 'Undo the removal'],
        ['1 to 4', 'Change view'],
        ['+ −', 'Zoom'],
      ]}
      scene={
        <CanvasScene
          cursor
          touch="scene"
          keepAlive
          shadows={false}
          camera={{ fov: 42, position: [-5, 13, 23], near: 0.05, far: 420 }}
          label={`Orbital laboratory: a star with ${bodies.length} bodies in orbit. ${current.name} is selected.`}
          poster={asset('renders/orbits.webp')}
        >
          <OrbitsLabScene
            ref={scene}
            bodies={bodies}
            run={run}
            mu={mu}
            rate={rate}
            paused={paused}
            mutual={mutual}
            areas={areas}
            view={view}
            selected={current.id}
            aiming={aiming}
            onSelect={setSelected}
            onLaunch={launch}
            onLost={report}
          />
        </CanvasScene>
      }
      controls={
        <>
          <div>
            <Segmented legend="View" options={VIEWS} value={view} onChange={setView} columns={2} />
            <ViewButtons scene={scene} />
          </div>
          <Slider
            label="Orbital speed"
            value={ratio}
            min={SPEED[0]}
            max={SPEED[1]}
            step={0.01}
            onChange={changeSpeed}
            display={`${ratio.toFixed(2)} × circular`}
            marks={[
              { value: 1, label: 'Circle' },
              { value: ESCAPE_RATIO, label: 'Escape' },
            ]}
            hint="Sets the sideways speed now, as a multiple of what a circular orbit needs at that distance."
          />
          <p className={styles.note}>{speedNote}</p>
          <Button onClick={launchHere} icon={Rocket} variant="outline" size="sm" disabled={full}>
            {full ? 'Eight probes is the limit' : 'Launch a probe at this speed'}
          </Button>
          <Segmented
            legend="Apply speed to"
            options={[
              { value: 'all', label: 'Everything' },
              { value: 'one', label: `Only ${current.name}` },
            ]}
            value={scope}
            onChange={setScope}
            columns={2}
          />
          <Slider
            label="Star’s gravity"
            value={pull}
            min={0}
            max={2.5}
            step={0.05}
            onChange={setPull}
            display={`${pull.toFixed(2)} ×`}
            hint="Changes the star’s mass while planets are moving. Their speed stays, so their orbits reshape at once."
          />
          <Slider label="Passage of time" value={rate} min={0.1} max={4} step={0.1} onChange={setRate} display={`${rate.toFixed(1)} ×`} />
          <Toggle label="Planets pull on each other" checked={mutual} onChange={setMutual} />
          <Toggle label="Show equal areas" checked={areas} onChange={setAreas} />
          {areas && <Wedges />}
          <BodyList bodies={bodies} selected={current.id} onSelect={setSelected} onRemove={remove} />
        </>
      }
    >
      <Explain title="An orbit is a fall that keeps missing.">
        <p>
          The star pulls each planet straight toward it, all the time. The planet does fall. It is also moving sideways, and at the right
          speed the star’s surface curves away <strong>exactly as fast as the planet drops</strong>. That speed gives a circle.
        </p>
        <p>
          Go slower and the path dips into an ellipse. Go faster and it swells outward. At 1.41 times circular speed, the square root of
          two, the ellipse never closes and the planet is gone.
        </p>
      </Explain>
      <Explain title="Far planets take much longer to go round." figure={<ThirdLaw />}>
        <p>
          A distant planet has further to travel and less pull to steer it, so it also moves more slowly. Kepler found the pattern in 1618:{' '}
          <strong>the square of the lap time grows with the cube of the distance.</strong> All eight planets of our own Solar System sit on
          that one line, and so do the five in this lab.
        </p>
      </Explain>
      <Explain title="What this lab leaves out.">
        <p>
          The motion is real Newtonian gravity, worked out 240 times a second. The system itself is invented and squeezed to fit a screen:
          planets are drawn far too large for their distances, and a year lasts seconds.
        </p>
        <p>
          Unless you switch it on, planets do not pull on each other, and the faint lines show the path each would take if only the star
          mattered. Planets pass through each other instead of colliding. The star itself stays pinned in place, where a real one would
          wobble slightly.
        </p>
      </Explain>
    </LabLayout>
  );
}
