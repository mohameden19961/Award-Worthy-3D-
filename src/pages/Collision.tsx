import { Aperture, Box, Circle, Cylinder, Snail, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CollisionDiagram } from '@/components/diagrams/CollisionDiagram';
import { EnergyChart } from '@/components/labs/EnergyChart';
import { Explain, LabLayout, Readout } from '@/components/labs/LabLayout';
import { ViewButtons } from '@/components/labs/ViewButtons';
import { CanvasScene } from '@/components/three/CanvasScene';
import { Button } from '@/components/ui/Button';
import { ramp } from '@/components/ui/MassType';
import { Segmented } from '@/components/ui/Segmented';
import { Slider } from '@/components/ui/Slider';
import { useAddress } from '@/hooks/useAddress';
import { useHotkeys } from '@/hooks/useHotkeys';
import { useIsCompact } from '@/hooks/useMediaQuery';
import { fixed } from '@/lib/format';
import { buildSetup, createPiece, MASS_RANGE, SIZE_RANGE, type PieceSpec, type SetupId, type ShapeId } from '@/physics/collisionSetups';
import { CollisionLabScene } from '@/scenes';
import type { CollisionLabHandle } from '@/scenes/CollisionLabScene';
import { useCollisionTelemetry } from '@/store/telemetry';
import { asset } from '@/lib/asset';
import styles from './Collision.module.css';

const profile = ramp(1, 0.1);
/** Most objects a visitor can add to a setup. */
const EXTRA = 14;

const SETUPS: ReadonlyArray<{ value: SetupId; label: string }> = [
  { value: 'break', label: 'The break' },
  { value: 'tower', label: 'Tower' },
  { value: 'cradle', label: 'Cradle' },
  { value: 'empty', label: 'Free space' },
];
const isSetup = (v: string | null): v is SetupId => SETUPS.some((s) => s.value === v);

const SHAPES: ReadonlyArray<{ value: ShapeId; label: string; icon: typeof Circle }> = [
  { value: 'sphere', label: 'Sphere', icon: Circle },
  { value: 'box', label: 'Cube', icon: Box },
  { value: 'cylinder', label: 'Cylinder', icon: Cylinder },
];

/** What each setup is best shown with. The visitor can change both at once afterwards. */
const DEFAULTS: Record<SetupId, { restitution: number; friction: number; speed: number }> = {
  break: { restitution: 0.92, friction: 0.2, speed: 9 },
  tower: { restitution: 0.15, friction: 0.6, speed: 7 },
  cradle: { restitution: 1, friction: 0.2, speed: 6 },
  empty: { restitution: 0.6, friction: 0.4, speed: 6 },
};

const bounceWord = (e: number) => (e < 0.08 ? 'wet clay' : e < 0.4 ? 'a beanbag' : e < 0.7 ? 'a wooden ball' : e < 0.9 ? 'a tennis ball' : e < 0.99 ? 'a glass marble' : 'nothing real');
const frictionWord = (f: number) => (f < 0.06 ? 'wet ice' : f < 0.25 ? 'polished steel' : f < 0.65 ? 'wood on wood' : f < 0.95 ? 'rubber on tarmac' : 'sticky tyres');

function Tally() {
  const { impacts, hardest } = useCollisionTelemetry();
  return (
    <dl>
      <Readout label="Impacts" value={String(impacts)} />
      <Readout label="Hardest" value={fixed(hardest)} unit="m/s" />
    </dl>
  );
}

/** What a launch led to, in words, once everything has come to rest. */
function useOutcome(launched: number) {
  const [outcome, setOutcome] = useState('');
  useEffect(() => {
    if (!launched) return;
    let peak = 0;
    let done = false;
    return useCollisionTelemetry.subscribe(({ now, impacts, hardest }) => {
      peak = Math.max(peak, now.kinetic);
      if (done || peak < 1 || now.kinetic > peak * 0.01) return;
      done = true;
      setOutcome(`At rest again. ${impacts} impacts, the hardest at ${fixed(hardest)} metres per second. Heat and sound took ${fixed(now.heat, 0)} joules.`);
    });
  }, [launched]);
  return launched ? outcome : '';
}

export default function Collision() {
  const [params] = useSearchParams();
  const compact = useIsCompact();
  const scene = useRef<CollisionLabHandle>(null);

  const [setup, setSetup] = useState<SetupId>(() => {
    const v = params.get('setup');
    return isSetup(v) ? v : 'break';
  });
  const [restitution, setRestitution] = useState(DEFAULTS[setup].restitution);
  const [friction, setFriction] = useState(DEFAULTS[setup].friction);
  const [speed, setSpeed] = useState(DEFAULTS[setup].speed);
  const [lifted, setLifted] = useState(1);
  const [run, setRun] = useState(1);
  const [pieces, setPieces] = useState<PieceSpec[]>(() => buildSetup(setup, 5));
  const [paused, setPaused] = useState(false);
  const [slow, setSlow] = useState(false);
  const [strobe, setStrobe] = useState(true);
  /** Counts launches. Zero again whenever the setup starts over. */
  const [launched, setLaunched] = useState(0);

  const [shape, setShape] = useState<ShapeId>('box');
  const [size, setSize] = useState(0.45);
  const [mass, setMass] = useState(4);

  useAddress({ setup: setup === 'break' ? undefined : setup });

  const cradle = setup === 'cradle';
  const spoken = useOutcome(launched);
  const placed = pieces.filter((p) => p.tone === 'copper' && !p.striker).length;
  const full = placed >= EXTRA;

  const next = useMemo(() => ({ shape, half: [size, size, size] as [number, number, number], tone: 'copper' as const }), [shape, size]);

  const load = (id: SetupId) => {
    setSetup(id);
    setRestitution(DEFAULTS[id].restitution);
    setFriction(DEFAULTS[id].friction);
    setSpeed(DEFAULTS[id].speed);
    restart(id);
  };
  const restart = (id: SetupId = setup) => {
    setPieces(buildSetup(id, 5));
    setPaused(false);
    setLaunched(0);
    setRun((n) => n + 1);
  };
  const place = (x: number, z: number) => {
    if (full || cradle) return;
    // Let it drop the last few centimetres, so it lands instead of appearing.
    setPieces((list) => [...list, createPiece({ ...next, mass, position: [x, size + 0.25, z] })]);
  };
  const placeSomewhere = () => {
    const angle = placed * 2.4;
    place(2.4 + Math.cos(angle) * 1.8, Math.sin(angle) * 1.6);
  };
  const launch = () => {
    setPaused(false);
    if (cradle) restart();
    else {
      scene.current?.launch(speed);
      setLaunched((n) => n + 1);
    }
  };
  const lift = (count: number) => {
    setLifted(count);
    restart();
  };

  useHotkeys({
    ' ': () => setPaused((v) => !v),
    r: () => restart(),
    l: launch,
    p: placeSomewhere,
    s: () => setSlow((v) => !v),
    t: () => setStrobe((v) => !v),
    '+': () => scene.current?.zoom(1.2),
    '=': () => scene.current?.zoom(1.2),
    '-': () => scene.current?.zoom(1 / 1.2),
  });

  return (
    <LabLayout
      id="collision"
      profile={profile}
      paused={paused}
      onTogglePause={() => setPaused((v) => !v)}
      onReset={() => restart()}
      spoken={spoken}
      slow={slow && 'one eighth'}
      status={cradle ? '5 steel balls' : `${pieces.length} objects`}
      actions={[
        { label: 'Slow motion', icon: Snail, onClick: () => setSlow((v) => !v), pressed: slow },
        { label: 'Strobe trails', icon: Aperture, onClick: () => setStrobe((v) => !v), pressed: strobe, disabled: cradle },
      ]}
      readouts={
        <>
          <Tally />
          {!compact && <EnergyChart />}
        </>
      }
      hint={
        cradle
          ? 'Pull a ball back and let go. Drag the background to look around, pinch to zoom.'
          : 'Launch the copper striker, or drag anything and throw it. Click the floor to place a new object.'
      }
      shortcuts={[
        ['Space', 'Pause or resume'],
        ['L', cradle ? 'Lift and release' : 'Launch the striker'],
        ['P', 'Place an object'],
        ['R', 'Reset'],
        ['S', 'Slow motion'],
        ['T', 'Strobe trails'],
        ['+ −', 'Zoom'],
      ]}
      scene={
        <CanvasScene
          cursor
          touch="scene"
          keepAlive
          camera={{ fov: 38, position: [-2.4, 3.6, 11.2], near: 0.1, far: 80 }}
          label={cradle ? 'Newton’s cradle: five steel balls on strings in front of a measuring screen.' : `Collision laboratory with ${pieces.length} objects in front of a measuring screen.`}
          poster={asset('renders/break.webp')}
        >
          <CollisionLabScene
            ref={scene}
            setup={setup}
            pieces={pieces}
            run={run}
            restitution={restitution}
            friction={friction}
            lifted={lifted}
            next={next}
            paused={paused}
            slow={slow}
            strobe={strobe && !cradle}
            onPlace={place}
          />
        </CanvasScene>
      }
      controls={
        <>
          <Segmented legend="Setup" options={SETUPS} value={setup} onChange={load} columns={2} />
          <div className={styles.launch}>
            {cradle ? (
              <Segmented
                legend="Balls lifted"
                options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))}
                value={String(lifted)}
                onChange={(v) => lift(Number(v))}
                columns={4}
              />
            ) : (
              <Slider label="Launch speed" value={speed} min={1} max={14} step={0.5} onChange={setSpeed} display={`${speed.toFixed(1)} m/s`} />
            )}
            <Button onClick={launch} icon={Zap} size="sm">
              {cradle ? 'Lift and release' : 'Launch the striker'}
            </Button>
          </div>
          <Slider
            label="Restitution"
            value={restitution}
            min={0}
            max={1}
            step={0.01}
            onChange={setRestitution}
            display={restitution.toFixed(2)}
            hint="Speed after an impact, divided by speed before it. Applies to every surface in the room."
          />
          <p className={styles.like}>{restitution > 0.985 ? 'A perfect bounce. Nothing real manages it.' : `Bounces like ${bounceWord(restitution)}.`}</p>
          {!cradle && (
            <>
              <Slider
                label="Friction"
                value={friction}
                min={0}
                max={1.2}
                step={0.01}
                onChange={setFriction}
                display={friction.toFixed(2)}
                hint="Sideways grip, as a share of the force pressing two surfaces together."
              />
              <p className={styles.like}>Grips like {frictionWord(friction)}.</p>
              <fieldset className={styles.next}>
                <legend>Next object</legend>
                <Segmented legend="Shape" hideLegend options={SHAPES} value={shape} onChange={setShape} columns={3} />
                <Slider label="Size" value={size} min={SIZE_RANGE[0]} max={SIZE_RANGE[1]} step={0.01} onChange={setSize} display={`${Math.round(size * 200)} cm`} />
                <Slider label="Mass" value={mass} min={MASS_RANGE[0]} max={MASS_RANGE[1]} step={0.5} onChange={setMass} display={`${mass.toFixed(1)} kg`} />
                <Button onClick={placeSomewhere} disabled={full} variant="outline" size="sm">
                  {full ? 'The room is full' : 'Place it'}
                </Button>
              </fieldset>
            </>
          )}
          <ViewButtons scene={scene} />
          {compact && <EnergyChart />}
        </>
      }
    >
      <Explain title="Momentum is kept. Energy is spent." figure={<CollisionDiagram showEnergy />}>
        <p>
          While two objects touch, each pushes the other just as hard, for just as long. Whatever momentum one gains the other loses, so the
          total <strong>cannot change</strong>. That holds for steel, clay and trains.
        </p>
        <p>
          Energy has no such protection. Restitution says how much of the closing speed comes back. At 1 the pair separates as fast as it
          met. At 0 it stays together, and the difference has become heat, sound and dents.
        </p>
      </Explain>
      <Explain title="Why a cradle counts.">
        <p>
          Drop two balls and two swing out. One ball leaving at double the speed would carry the same momentum, but it would need{' '}
          <strong>twice the energy</strong>, and there is nowhere for that to come from. Two balls at the original speed is the only answer
          that balances both accounts.
        </p>
        <p>
          Nothing here is scripted. The five balls are hinged bodies set a centimetre apart, and the engine works out each contact in turn.
          Lower the restitution and the pattern falls apart.
        </p>
      </Explain>
    </LabLayout>
  );
}
