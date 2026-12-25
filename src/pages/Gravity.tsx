import { ArrowUpRight, ChevronLeft, ChevronRight, Plus, Snail, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Explain, LabLayout, Readout } from '@/components/labs/LabLayout';
import { PushButtons, ViewButtons } from '@/components/labs/ViewButtons';
import { CanvasScene } from '@/components/three/CanvasScene';
import { Segmented } from '@/components/ui/Segmented';
import { Slider } from '@/components/ui/Slider';
import { well } from '@/components/ui/MassType';
import { InverseSquare } from '@/components/diagrams/InverseSquare';
import { ENVIRONMENT_LIST, ENVIRONMENTS, type EnvironmentId } from '@/data/environments';
import { useAddress } from '@/hooks/useAddress';
import { useHotkeys } from '@/hooks/useHotkeys';
import { useNotice } from '@/hooks/useNotice';
import { fixed, listOf } from '@/lib/format';
import { buildStudy, createBody, MASS_MAX, MASS_MIN, MAX_SPHERES, sphereRadius, STUDY_WORLD, type BodySpec, type StudyId } from '@/physics/gravityStudies';
import { terminalVelocity } from '@/physics/forces';
import { GravityLabScene } from '@/scenes';
import type { GravityLabHandle } from '@/scenes/GravityLabScene';
import { useGravityTelemetry } from '@/store/telemetry';
import { asset } from '@/lib/asset';
import styles from './Gravity.module.css';

const profile = well(0.5, 0.2, 1.1);

const STUDIES: ReadonlyArray<{ value: StudyId; label: string }> = [
  { value: 'free', label: 'Free play' },
  { value: 'drop', label: 'Drop test' },
  { value: 'binary', label: 'Binary' },
  { value: 'cluster', label: 'Cluster' },
];

const WORLDS = ENVIRONMENT_LIST.map((e) => ({ value: e.id, label: e.name }));
const isWorld = (v: string | null): v is EnvironmentId => v !== null && Object.hasOwn(ENVIRONMENTS, v);
const isStudy = (v: string | null): v is StudyId => STUDIES.some((s) => s.value === v);

function LiveReadouts({ isVoid }: { isVoid: boolean }) {
  const { fastest, kinetic } = useGravityTelemetry();
  return (
    <dl>
      <Readout label="Fastest sphere" value={fixed(fastest)} unit="m/s" />
      <Readout label={isVoid ? 'Energy of motion' : 'Kinetic energy'} value={fixed(kinetic, 0)} unit="J" />
    </dl>
  );
}

function Landings() {
  const landings = useGravityTelemetry((s) => s.landings);
  return (
    <div className={styles.landings}>
      <h2>Landing times</h2>
      {landings.length === 0 ? (
        <p>Falling. Press reset to drop them again.</p>
      ) : (
        <ol>
          {landings.map((l) => (
            <li key={l.mass}>
              <span>{l.mass} kg</span>
              <strong>{l.time.toFixed(2)} s</strong>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function SelectedReadout() {
  const selected = useGravityTelemetry((s) => s.selected);
  if (!selected) return null;
  return (
    <p className={styles.selectedNow}>
      Moving at {fixed(selected.speed)} m/s, {fixed(selected.height)} m up
    </p>
  );
}

export default function Gravity() {
  const [params] = useSearchParams();
  const scene = useRef<GravityLabHandle>(null);

  const [study, setStudy] = useState<StudyId>(() => {
    const v = params.get('study');
    return isStudy(v) ? v : 'free';
  });
  const [world, setWorld] = useState<EnvironmentId>(() => {
    const v = params.get('world');
    return STUDY_WORLD[study] ?? (isWorld(v) ? v : 'earth');
  });
  const [gravity, setGravity] = useState(ENVIRONMENTS[world].gravity);
  const [mass, setMass] = useState(5);
  const [run, setRun] = useState(0);
  const [bodies, setBodies] = useState<BodySpec[]>(() => buildStudy(study, world, ENVIRONMENTS[world].gravity));
  const [selected, setSelected] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [slow, setSlow] = useState(false);
  const [vectors, setVectors] = useState(false);

  const { notice, say, clear } = useNotice();
  const [spoken, setSpoken] = useState('');
  // A study that belongs to one world implies it, so the address only names a world when it adds something.
  useAddress({ study: study === 'free' ? undefined : study, world: world === 'earth' || STUDY_WORLD[study] === world ? undefined : world });

  const isVoid = world === 'void';
  const environment = ENVIRONMENTS[world];
  const picked = bodies.find((b) => b.id === selected) ?? null;
  const full = bodies.length >= MAX_SPHERES;

  const returned = useCallback(() => say('A sphere left the lab. It was put back above the platform.'), [say]);

  // The drop test's result, once it is complete.
  const dropped = study === 'drop' ? bodies.length : Infinity;
  useEffect(
    () =>
      useGravityTelemetry.subscribe(({ landings }, before) => {
        if (landings !== before.landings && landings.length === dropped) setSpoken(`All landed: ${listOf(landings.map((l) => `${l.mass} kg after ${l.time.toFixed(2)} seconds`))}.`);
      }),
    [dropped],
  );

  const start = (nextStudy: StudyId, nextWorld: EnvironmentId, nextGravity: number) => {
    setBodies(buildStudy(nextStudy, nextWorld, nextGravity));
    setSelected(null);
    setPaused(false);
    clear();
    setRun((n) => n + 1);
  };

  const changeWorld = (next: EnvironmentId) => {
    const g = ENVIRONMENTS[next].gravity;
    const crossing = (next === 'void') !== isVoid;
    const nextStudy = crossing ? 'free' : study;
    setWorld(next);
    setGravity(g);
    // Leaving or entering the void needs a fresh start. Between planets the spheres stay put.
    if (crossing || study === 'drop') {
      setStudy(nextStudy);
      start(nextStudy, next, g);
    }
  };

  const changeStudy = (next: StudyId) => {
    const required = STUDY_WORLD[next];
    const nextWorld = required ?? (next === 'drop' && isVoid ? 'earth' : world);
    const g = nextWorld === world ? gravity : ENVIRONMENTS[nextWorld].gravity;
    setStudy(next);
    setWorld(nextWorld);
    setGravity(g);
    start(next, nextWorld, g);
  };

  const add = (position?: [number, number, number]) => {
    if (full) return;
    const i = bodies.length;
    const angle = i * 2.4;
    const at: [number, number, number] = position ?? (isVoid ? [Math.cos(angle) * 6, (i % 3) - 1, Math.sin(angle) * 6] : [Math.cos(angle) * 1.6, 8.5, Math.sin(angle) * 1.6]);
    const velocity: [number, number, number] = isVoid ? [-Math.sin(angle) * 2, 0, Math.cos(angle) * 2] : [0, 0, 0];
    const body = createBody(mass, at, velocity, i);
    setBodies((list) => [...list, body]);
  };

  const changeMass = (value: number) => {
    if (picked) setBodies((list) => list.map((b) => (b.id === picked.id ? { ...b, mass: value } : b)));
    else setMass(value);
  };

  const remove = () => {
    if (!picked) return;
    const index = bodies.indexOf(picked);
    const back = { ...picked, ...scene.current?.motion(picked.id) };
    setBodies((list) => list.filter((b) => b.id !== picked.id));
    setSelected(null);
    say(`Sphere ${index + 1} removed.`, {
      label: 'Undo',
      run: () => {
        setBodies((list) => (list.length < MAX_SPHERES ? [...list.slice(0, index), back, ...list.slice(index)] : list));
        setSelected(back.id);
        clear();
      },
    });
  };

  const cycle = (step: number) => {
    if (!bodies.length) return;
    const index = bodies.findIndex((b) => b.id === selected);
    const to = index < 0 ? 0 : (index + step + bodies.length) % bodies.length;
    setSelected(bodies[to].id);
    setSpoken(`Sphere ${to + 1} of ${bodies.length} picked, ${bodies[to].mass.toFixed(1)} kilograms.`);
  };

  const push = (direction: [number, number, number]) => picked && scene.current?.nudge(picked.id, direction);
  const nudge = (direction: [number, number, number]) => () => push(direction);
  const togglePause = () => setPaused((v) => !v);
  const reset = () => start(study, world, gravity);

  useHotkeys({
    ' ': togglePause,
    r: reset,
    a: () => add(),
    v: () => setVectors((x) => !x),
    s: () => setSlow((x) => !x),
    '[': () => cycle(-1),
    ']': () => cycle(1),
    delete: remove,
    backspace: remove,
    u: () => notice?.action?.run(),
    arrowleft: nudge([-1, 0, 0]),
    arrowright: nudge([1, 0, 0]),
    arrowup: nudge([0, 1, 0]),
    arrowdown: nudge([0, 0, 1]),
    '+': () => scene.current?.zoom(1.2),
    '=': () => scene.current?.zoom(1.2),
    '-': () => scene.current?.zoom(1 / 1.2),
  });

  const massValue = picked ? picked.mass : mass;
  const vt = useMemo(() => terminalVelocity(massValue, sphereRadius(massValue), gravity, environment.air), [massValue, gravity, environment.air]);

  return (
    <LabLayout
      id="gravity"
      profile={profile}
      paused={paused}
      onTogglePause={togglePause}
      onReset={reset}
      status={`${bodies.length} of ${MAX_SPHERES} spheres`}
      actions={[
        { label: full ? 'The lab is full' : 'Add a sphere', icon: Plus, onClick: () => add(), disabled: full },
        { label: 'Slow motion', icon: Snail, onClick: () => setSlow((v) => !v), pressed: slow },
      ]}
      notice={notice}
      spoken={spoken}
      slow={slow && 'one fifth'}
      empty={bodies.length === 0 && { text: 'Nothing left to fall.', action: 'Bring the spheres back', run: reset }}
      readouts={<LiveReadouts isVoid={isVoid} />}
      hint={isVoid ? 'Drag a sphere to throw it. Drag the background to look around, pinch to zoom.' : 'Drag a sphere to throw it, click the ground to drop another. Drag the background to look around, pinch to zoom.'}
      shortcuts={[
        ['Space', 'Pause or resume'],
        ['R', 'Reset'],
        ['A', 'Add a sphere'],
        ['S', 'Slow motion'],
        ['V', 'Velocity arrows'],
        ['[ ]', 'Pick a sphere'],
        ['← → ↑ ↓', 'Push the picked sphere'],
        ['Delete', 'Remove it'],
        ['U', 'Undo the removal'],
        ['+ −', 'Zoom'],
      ]}
      scene={
        <CanvasScene
          cursor
          touch="scene"
          keepAlive
          camera={{ fov: 40, position: [0, 5.4, 14], near: 0.1, far: 160 }}
          label={`Gravity laboratory set to ${environment.name}, holding ${bodies.length} metal spheres. Use the controls or keyboard to add, push and weigh them.`}
          poster={asset('renders/lattice.webp')}
          onPointerMissed={() => setSelected(null)}
        >
          <GravityLabScene
            ref={scene}
            world={world}
            gravity={gravity}
            bodies={bodies}
            run={run}
            selected={selected}
            paused={paused}
            slow={slow}
            vectors={vectors}
            onSelect={setSelected}
            onAddAt={add}
            onReturn={returned}
          />
        </CanvasScene>
      }
      controls={
        <>
          <Segmented legend="Environment" options={WORLDS} value={world} onChange={changeWorld} columns={3} />
          <p className={styles.note}>{environment.note}</p>
          <Slider
            label={isVoid ? 'Mutual attraction' : 'Gravity'}
            value={gravity}
            min={0}
            max={isVoid ? 20 : 30}
            step={isVoid ? 0.1 : 0.01}
            onChange={setGravity}
            display={isVoid ? `${gravity.toFixed(1)} G` : `${gravity.toFixed(2)} m/s²`}
            marks={isVoid ? undefined : [{ value: 1.62, label: 'Moon' }, { value: 9.81, label: 'Earth' }, { value: 24.79, label: 'Jupiter' }]}
            hint={isVoid ? 'How strongly every sphere pulls on every other. Real spheres this light would need days to meet.' : 'Acceleration of anything that falls. It acts on all masses equally.'}
          />
          <Slider
            label={picked ? 'Mass of picked sphere' : 'Mass of next sphere'}
            value={massValue}
            min={MASS_MIN}
            max={MASS_MAX}
            step={0.5}
            onChange={changeMass}
            display={`${massValue.toFixed(1)} kg`}
            hint="All spheres share one density, so a heavier one is also larger."
          />
          <p className={styles.terminal}>
            {isVoid || environment.air === 0 ? 'No air, so no terminal velocity.' : `Terminal velocity here: ${vt.toFixed(1)} m/s`}
          </p>
          <div className={styles.picker}>
            <button type="button" onClick={() => cycle(-1)} aria-label="Pick previous sphere" aria-disabled={!bodies.length || undefined}>
              <ChevronLeft size={18} />
            </button>
            <span>{picked ? `Sphere ${bodies.indexOf(picked) + 1} of ${bodies.length}` : 'No sphere picked'}</span>
            <button type="button" onClick={() => cycle(1)} aria-label="Pick next sphere" aria-disabled={!bodies.length || undefined}>
              <ChevronRight size={18} />
            </button>
            <button type="button" onClick={remove} aria-label="Remove picked sphere" title="Remove picked sphere" aria-disabled={!picked || undefined}>
              <Trash2 size={16} />
            </button>
            <button type="button" onClick={() => setVectors((v) => !v)} aria-label="Show velocity arrows" aria-pressed={vectors} title="Velocity arrows">
              <ArrowUpRight size={18} />
            </button>
          </div>
          {picked && (
            <>
              <PushButtons onPush={push} />
              <SelectedReadout />
            </>
          )}
          <Segmented legend="Study" options={STUDIES} value={study} onChange={changeStudy} columns={2} />
          {study === 'drop' && <Landings key={run} />}
          <ViewButtons scene={scene} />
        </>
      }
    >
      <Explain title="Heavier does not mean faster. Air is what makes it look that way.">
        <p>
          A 20 kilogram sphere feels twenty times the pull of a 1 kilogram one. It is also twenty times harder to get moving. The two
          cancel <strong>exactly</strong>, so every mass gains speed at the same rate. Run the drop test on the Moon and check the landing
          times.
        </p>
        <p>
          On Earth the air pushes back, and it pushes on area, not mass. A small light sphere soon meets as much resistance as it has
          weight. From then on it stops accelerating while the heavy one keeps going.
        </p>
      </Explain>
      <Explain title="Take away the ground and gravity becomes a conversation." figure={<InverseSquare />}>
        <p>
          In deep space there is no down. Each sphere pulls every other sphere toward it, <strong>equally and in opposite directions</strong>
          , and the sheet beneath them shows the combined field: the steeper the slope, the stronger the pull.
        </p>
        <p>
          The lab uses Newton’s law with a small softening term so that two overlapping spheres do not produce an infinite force. Its
          strength is scaled up enormously. Two real 14 kilogram spheres, starting five metres apart, would need three and a half days to fall together.
        </p>
      </Explain>
    </LabLayout>
  );
}
