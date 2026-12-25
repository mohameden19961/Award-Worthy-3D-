import type { CameraControls } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { BallCollider, RigidBody, useAfterPhysicsStep, useBeforePhysicsStep, type RapierRigidBody } from '@react-three/rapier';
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref, type RefObject } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, NormalBlending, Vector3, type Group } from 'three';
import { turnBy, zoomBy, type CameraHandle } from '@/components/three/camera';
import { CameraController } from '@/components/three/CameraController';
import { Effects } from '@/components/three/Effects';
import { PHYSICS_HZ, PhysicsWorld } from '@/components/three/PhysicsWorld';
import { Planet, Sun } from '@/components/three/Planet';
import { drawnPosition } from '@/components/three/poses';
import { Stars } from '@/components/three/Stars';
import { Tag } from '@/components/three/Tag';
import { useIsCompact, useReducedMotion } from '@/hooks/useMediaQuery';
import type { Attractor } from '@/physics/forces';
import { circularSpeed, type Orbit, orbitFromState, samePath, sampleOrbit } from '@/physics/kepler';
import { fromEngine, toEngine } from '@/physics/leapfrog';
import { describeOrbit, EDGE, hitsStar, launchState, orbitalAccelerations, PLANETS, STAR_RADIUS, withSpeed, type OrbitBody } from '@/physics/orbitSystem';
import type { Vec3 } from '@/physics/vec';
import { useCursor } from '@/store/cursor';
import { useOrbitTelemetry, type OrbitReading } from '@/store/telemetry';
import styles from './OrbitsLabScene.module.css';

export type OrbitView = 'free' | 'top' | 'edge' | 'ride';

export interface OrbitsLabHandle extends CameraHandle {
  /** Gives bodies a new sideways speed, as a multiple of circular speed. Lost planets start over. */
  setSpeed: (ratio: number, id: string | null) => void;
  /** Where a body is and how it moves right now, so that it can be put back later. */
  motion: (id: string) => { position: Vec3; velocity: Vec3 } | null;
}

interface Props {
  bodies: OrbitBody[];
  run: number;
  mu: number;
  rate: number;
  paused: boolean;
  mutual: boolean;
  areas: boolean;
  view: OrbitView;
  selected: string;
  aiming: boolean;
  onSelect: (id: string) => void;
  onLaunch: (position: Vec3, velocity: Vec3) => void;
  /** A body hit the star or left the system. */
  onLost: (body: OrbitBody, state: 'fell' | 'gone') => void;
  ref?: Ref<OrbitsLabHandle>;
}

interface Entry {
  body: RapierRigidBody;
  spec: OrbitBody;
  state: OrbitReading['state'];
}
type Registry = Map<string, Entry>;

const PATH_POINTS = 220;
const TRAIL_POINTS = 260;

/* -------------------------------------------------------------------- Forces */

const STEP = 1 / PHYSICS_HZ;
const inPlay = ({ state }: Entry) => state === 'bound' || state === 'escaping';

/** Where a body is and how fast it truly moves there. The engine keeps velocity half a step behind. */
const trueVelocity = (body: RapierRigidBody, mu: number) => fromEngine(body.translation(), body.linvel(), mu, STEP);

/** The star pulls on everything. With `mutual` on, the planets pull on each other as well. */
function Gravity({ registry, mu, mutual }: { registry: RefObject<Registry>; mu: number; mutual: boolean }) {
  /** Reused, because this runs up to a thousand times a second. */
  const work = useRef<{ bodies: Attractor[]; pull: Vec3[] }>({ bodies: [], pull: [] });
  useBeforePhysicsStep((world) => {
    const { bodies, pull } = work.current;
    let n = 0;
    for (const entry of registry.current.values()) {
      if (!inPlay(entry)) continue;
      const position = entry.body.translation();
      bodies[n] ??= { position, mass: 0, size: 0 };
      bodies[n].position = position;
      bodies[n].mass = entry.spec.share;
      bodies[n].size = entry.spec.radius;
      pull[n] ??= { x: 0, y: 0, z: 0 };
      n++;
    }
    bodies.length = pull.length = n;
    orbitalAccelerations(bodies, mu, mutual, pull);
    let i = 0;
    for (const entry of registry.current.values()) {
      if (!inPlay(entry)) continue;
      const a = pull[i++];
      const k = entry.body.mass() * world.timestep;
      entry.body.applyImpulse({ x: a.x * k, y: a.y * k, z: a.z * k }, true);
    }
  });
  return null;
}

/* -------------------------------------------------------------------- Bodies */

function makeLine(points: number, vertexColors: boolean) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points * 3), 3));
  if (vertexColors) geometry.setAttribute('color', new BufferAttribute(new Float32Array(points * 3), 3));
  const line = new Line(geometry, new LineBasicMaterial({ transparent: true, depthWrite: false, vertexColors, blending: vertexColors ? AdditiveBlending : NormalBlending }));
  line.frustumCulled = false;
  line.raycast = () => {};
  return line;
}

function OrbitingBody({ spec, selected, registry, mu, aiming, label, onSelect }: { spec: OrbitBody; selected: boolean; registry: RefObject<Registry>; mu: number; aiming: boolean; label: boolean; onSelect: (id: string) => void }) {
  const body = useRef<RapierRigidBody>(null);
  const visual = useRef<Group>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const setCursor = useCursor((s) => s.set);

  const path = useMemo(() => makeLine(PATH_POINTS, false), []);
  const trail = useMemo(() => makeLine(TRAIL_POINTS, true), []);
  const tint = useMemo(() => new Color(spec.color), [spec.color]);
  const clock = useRef({ trail: 0, path: 1, filled: false, grown: false, drawn: null as Orbit | null }).current;
  /** The launch, as the engine wants it. Later changes to gravity must not repeat it. */
  const [start] = useState(() => ({ at: spec.position, velocity: toEngine(spec.position, spec.velocity, mu, STEP) }));

  useEffect(() => {
    const entries = registry.current;
    if (body.current) entries.set(spec.id, { body: body.current, spec, state: 'bound' });
    return () => void entries.delete(spec.id);
  }, [spec, registry]);

  useEffect(() => {
    const color = trail.geometry.attributes.color as BufferAttribute;
    for (let i = 0; i < TRAIL_POINTS; i++) {
      const k = (i / (TRAIL_POINTS - 1)) ** 2 * 0.9;
      color.setXYZ(i, tint.r * k, tint.g * k, tint.b * k);
    }
    color.needsUpdate = true;
    return () => {
      for (const line of [trail, path]) {
        line.geometry.dispose();
        (line.material as LineBasicMaterial).dispose();
      }
    };
  }, [trail, path, tint]);

  useAfterPhysicsStep((world) => {
    clock.trail += world.timestep;
    if (clock.trail < 0.03) return;
    clock.trail = 0;
    const p = body.current?.translation();
    if (!p) return;
    const array = trail.geometry.attributes.position.array as Float32Array;
    // A jump means the body was relaunched, so the old trail no longer applies.
    const n = array.length;
    const jump = Math.hypot(array[n - 3] - p.x, array[n - 2] - p.y, array[n - 1] - p.z) > 1.4;
    if (!clock.filled || jump) {
      for (let i = 0; i < n; i += 3) array.set([p.x, p.y, p.z], i);
      clock.filled = true;
    }
    array.copyWithin(0, 3);
    array[n - 3] = p.x;
    array[n - 2] = p.y;
    array[n - 1] = p.z;
    clock.grown = true;
  });

  useFrame((_, delta) => {
    const entry = registry.current.get(spec.id);
    const lost = !entry || entry.state === 'fell' || entry.state === 'gone';
    if (visual.current) visual.current.visible = !lost;
    path.visible = trail.visible = !lost;
    if (tag.current) tag.current.style.opacity = lost ? '0' : '1';
    if (lost || !body.current) return;
    if (clock.grown) trail.geometry.attributes.position.needsUpdate = true;
    clock.grown = false;
    clock.path += delta;
    if (clock.path < 0.05) return;
    clock.path = 0;
    const orbit = orbitFromState(body.current.translation(), trueVelocity(body.current, mu), mu);
    // An undisturbed orbit keeps its shape, so its line is worked out and sent to the GPU once.
    if (!clock.drawn || !samePath(clock.drawn, orbit)) {
      sampleOrbit(orbit, PATH_POINTS, EDGE, path.geometry.attributes.position.array as Float32Array);
      path.geometry.attributes.position.needsUpdate = true;
      clock.drawn = orbit;
    }
    const material = path.material as LineBasicMaterial;
    material.color.set(hitsStar(orbit.bound, orbit.periapsis, orbit.inbound) ? '#ff5a4a' : orbit.bound ? '#7f8fc4' : '#ffb27a');
    material.opacity = selected ? 0.95 : 0.34;
  });

  return (
    <>
      <RigidBody
        ref={body}
        colliders={false}
        canSleep={false}
        linearDamping={0}
        angularDamping={0}
        position={[start.at.x, start.at.y, start.at.z]}
        linearVelocity={[start.velocity.x, start.velocity.y, start.velocity.z]}
      >
        {/* Paths may cross in a crowded sky, so bodies pass each other instead of bouncing. */}
        <BallCollider args={[spec.radius]} mass={1} sensor />
        <group ref={visual}>
          {spec.look ? (
            <Planet look={spec.look} radius={spec.radius} segments={64} octaves={spec.radius > 0.6 ? 5 : 4} sunIntensity={2.5} ambient={0.05} />
          ) : (
            <mesh>
              <octahedronGeometry args={[spec.radius, 0]} />
              <meshBasicMaterial color={spec.color} toneMapped={false} />
            </mesh>
          )}
          <mesh
            visible={false}
            onClick={(e) => {
              if (aiming || e.delta > 8) return;
              e.stopPropagation();
              onSelect(spec.id);
            }}
            onPointerOver={(e) => {
              if (aiming) return;
              e.stopPropagation();
              setCursor('select', spec.name);
            }}
            onPointerOut={() => useCursor.getState().mode === 'select' && setCursor('look')}
          >
            <sphereGeometry args={[Math.max(spec.radius * 1.5, 0.75), 12, 8]} />
          </mesh>
          {label && (
            <Tag position={[0, spec.radius * 1.2 + 0.28, 0]}>
              <span ref={tag} className={styles.tag} data-selected={selected} aria-hidden="true">
                {spec.name}
              </span>
            </Tag>
          )}
        </group>
      </RigidBody>
      <primitive object={path} />
      <primitive object={trail} />
    </>
  );
}

/* --------------------------------------------------------------- Equal areas */

const SECTORS = 12;
const SLICES = 20;

/** Fills in the area swept by the line from star to planet, one wedge per twelfth of a period. */
function EqualAreas({ registry, id, mu, on, run }: { registry: RefObject<Registry>; id: string; mu: number; on: boolean; run: number }) {
  const mesh = useMemo(() => {
    const vertices = SECTORS * SLICES * 3;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices * 3), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(vertices * 3), 3));
    const m = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, side: DoubleSide, depthWrite: false, blending: AdditiveBlending }));
    m.frustumCulled = false;
    m.raycast = () => {};
    return m;
  }, []);
  const state = useRef({ sector: 0, slice: 0, clock: 0, area: 0, last: null as Vec3 | null, areas: [] as number[], signature: '' }).current;

  const clear = () => {
    (mesh.geometry.attributes.position.array as Float32Array).fill(0);
    mesh.geometry.attributes.position.needsUpdate = true;
    Object.assign(state, { sector: 0, slice: 0, clock: 0, area: 0, last: null, areas: [] });
    useOrbitTelemetry.setState({ areas: [] });
  };
  useEffect(clear, [id, mu, on, run]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    },
    [mesh],
  );

  useAfterPhysicsStep((world) => {
    const entry = on ? registry.current.get(id) : undefined;
    if (!entry || entry.state !== 'bound') return;
    const p = { ...entry.body.translation() };
    const { period, a } = orbitFromState(p, trueVelocity(entry.body, mu), mu);
    // A jump in size means a new launch. Old wedges belong to the old orbit.
    const signature = a.toFixed(1);
    if (state.signature !== signature && state.last && Math.abs(Number(state.signature) - a) > 0.6) clear();
    state.signature = signature;
    if (!Number.isFinite(period)) return;
    if (!state.last) state.last = p;
    state.clock += world.timestep;
    if (state.clock < period / SECTORS / SLICES) return;
    state.clock = 0;

    const l = state.last;
    const cx = l.y * p.z - l.z * p.y;
    const cy = l.z * p.x - l.x * p.z;
    const cz = l.x * p.y - l.y * p.x;
    state.area += 0.5 * Math.hypot(cx, cy, cz);

    const position = mesh.geometry.attributes.position as BufferAttribute;
    const color = mesh.geometry.attributes.color as BufferAttribute;
    const base = ((state.sector % SECTORS) * SLICES + state.slice) * 3;
    const k = state.sector % 2 ? 0.2 : 0.09;
    position.setXYZ(base, 0, 0, 0);
    position.setXYZ(base + 1, l.x, l.y, l.z);
    position.setXYZ(base + 2, p.x, p.y, p.z);
    for (let i = 0; i < 3; i++) color.setXYZ(base + i, 0.29 * k, 0.85 * k, k);
    position.needsUpdate = color.needsUpdate = true;
    state.last = p;
    state.slice += 1;
    if (state.slice === SLICES) {
      state.areas = [...state.areas, state.area].slice(-4);
      state.slice = 0;
      state.area = 0;
      state.sector += 1;
      useOrbitTelemetry.setState({ areas: state.areas });
    }
  });
  return <primitive object={mesh} visible={on} />;
}

/* ------------------------------------------------------------------ Readings */

/** Watches for bodies that fall in or leave, and publishes every orbit's numbers. */
function Readings({ registry, mu, onLost, flash }: { registry: RefObject<Registry>; mu: number; onLost: Props['onLost']; flash: RefObject<(at: Vec3) => void> }) {
  const clock = useRef(0);
  useAfterPhysicsStep(() => {
    for (const entry of registry.current.values()) {
      if (entry.state === 'fell' || entry.state === 'gone') continue;
      const p = entry.body.translation();
      const r = Math.hypot(p.x, p.y, p.z);
      if (r > STAR_RADIUS + entry.spec.radius * 0.3 && r < EDGE) continue;
      entry.state = r < EDGE ? 'fell' : 'gone';
      if (entry.state === 'fell') flash.current(p);
      entry.body.setEnabled(false);
      onLost(entry.spec, entry.state);
    }
  });
  useFrame((_, delta) => {
    clock.current += delta;
    if (clock.current < 0.12) return;
    clock.current = 0;
    const readings: Record<string, OrbitReading> = {};
    for (const [id, entry] of registry.current) {
      const p = entry.body.translation();
      const v = trueVelocity(entry.body, mu);
      const orbit = orbitFromState(p, v, mu);
      const distance = Math.hypot(p.x, p.y, p.z);
      const speed = Math.hypot(v.x, v.y, v.z);
      if (entry.state === 'bound' || entry.state === 'escaping') entry.state = orbit.bound ? 'bound' : 'escaping';
      readings[id] = { id, distance, speed, ratio: speed / circularSpeed(mu, distance), eccentricity: orbit.e, periapsis: orbit.periapsis, inbound: orbit.inbound, period: orbit.period, state: entry.state };
    }
    useOrbitTelemetry.setState({ readings });
  });
  return null;
}

function Flash({ api }: { api: RefObject<(at: Vec3) => void> }) {
  const mesh = useRef<Mesh>(null);
  const age = useRef(9);
  useEffect(() => {
    api.current = (at) => {
      mesh.current?.position.set(at.x, at.y, at.z);
      age.current = 0;
    };
  }, [api]);
  useFrame((_, delta) => {
    if (!mesh.current) return;
    age.current += Math.min(delta, 0.05) * 1.6;
    const t = Math.min(1, age.current);
    mesh.current.visible = t < 1;
    mesh.current.scale.setScalar(0.3 + 1.7 * (1 - (1 - t) ** 3));
    (mesh.current.material as MeshBasicMaterial).color.setScalar((1 - t) ** 2 * 3);
  });
  return (
    <mesh ref={mesh} visible={false} raycast={() => null}>
      <sphereGeometry args={[1, 32, 24]} />
      <meshBasicMaterial transparent blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/* --------------------------------------------------------------------- Probe */

const DRAG_TO_SPEED = 1.1;

/** Press to choose a spot, drag to choose a velocity, and see the orbit before letting go. */
function ProbeAim({ mu, onLaunch }: { mu: number; onLaunch: Props['onLaunch'] }) {
  const setCursor = useCursor((s) => s.set);
  const [start, setStart] = useState<Vector3 | null>(null);
  const tip = useRef(new Vector3());
  const preview = useMemo(() => makeLine(PATH_POINTS, false), []);
  const arrow = useMemo(() => makeLine(2, false), []);

  useEffect(() => {
    setCursor('place', 'Press, then drag');
    return () => {
      setCursor('look');
      for (const line of [preview, arrow]) {
        line.geometry.dispose();
        (line.material as LineBasicMaterial).dispose();
      }
    };
  }, [setCursor, preview, arrow]);

  const velocity = () => tip.current.clone().sub(start!).multiplyScalar(DRAG_TO_SPEED).clampLength(0, 14);
  const draw = () => {
    if (!start) return;
    const v = velocity();
    const orbit = orbitFromState(start, v, mu);
    sampleOrbit(orbit, PATH_POINTS, EDGE, preview.geometry.attributes.position.array as Float32Array);
    preview.geometry.attributes.position.needsUpdate = true;
    (preview.material as LineBasicMaterial).color.set(hitsStar(orbit.bound, orbit.periapsis, orbit.inbound) ? '#ff5a4a' : orbit.bound ? '#49d9ff' : '#ffb27a');
    (arrow.geometry.attributes.position.array as Float32Array).set([...start.toArray(), ...tip.current.toArray()]);
    arrow.geometry.attributes.position.needsUpdate = true;
    const path = describeOrbit(orbit.e, orbit.bound, orbit.periapsis, orbit.inbound);
    setCursor('place', mu > 0 ? `${path}, ${(v.length() / circularSpeed(mu, start.length())).toFixed(2)} × circular` : path);
  };

  return (
    <>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          if (e.point.length() < STAR_RADIUS * 1.4 || e.point.length() > EDGE * 0.7) return;
          (e.target as Element).setPointerCapture(e.pointerId);
          tip.current.copy(e.point);
          setStart(e.point.clone());
        }}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          if (!start) return;
          tip.current.copy(e.point);
          draw();
        }}
        onPointerUp={() => {
          if (!start) return;
          onLaunch(start, velocity());
          setStart(null);
          setCursor('place', 'Press, then drag');
        }}
        onPointerCancel={() => setStart(null)}
      >
        <circleGeometry args={[EDGE, 48]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={DoubleSide} />
      </mesh>
      <polarGridHelper args={[20, 12, 10, 96, '#26365a', '#1b2540']} raycast={() => null} />
      {start && (
        <>
          <mesh position={start}>
            <octahedronGeometry args={[0.18, 0]} />
            <meshBasicMaterial color="#ffb27a" toneMapped={false} />
          </mesh>
          <primitive object={preview} />
          <primitive object={arrow} />
        </>
      )}
    </>
  );
}

/* -------------------------------------------------------------------- Camera */

function CameraRig({ view, registry, selected, controls }: { view: OrbitView; registry: RefObject<Registry>; selected: string; controls: RefObject<CameraControls | null> }) {
  const compact = useIsCompact();
  const reduced = useReducedMotion();
  const ride = useRef({ angle: 0, at: new Vector3() }).current;

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const far = compact ? 1.75 : 1;
    const smooth = !reduced;
    void c.setFocalOffset(compact ? 0 : view === 'ride' ? 0.8 : 4.2, view === 'ride' ? 0 : compact ? 2 : 0, 0, smooth);
    if (view === 'free') void c.setLookAt(-5 * far, 13 * far, 23 * far, 0, 0, 0, smooth);
    if (view === 'top') void c.setLookAt(0, 34 * far, 0.02, 0, 0, 0, smooth);
    if (view === 'edge') void c.setLookAt(0, 0.9, 30 * far, 0, 0, 0, smooth);
    if (view === 'ride') {
      const entry = registry.current.get(selected);
      if (!entry) return;
      const p = entry.body.translation();
      const { radius } = entry.spec;
      const d = Math.hypot(p.x, p.z);
      ride.angle = Math.atan2(p.x, p.z);
      // Behind the planet, a little to one side, with the star ahead.
      const back = radius * 5.5 + 1.1;
      const side = radius * 1.8 + 0.4;
      const ox = (p.x / d) * back + (p.z / d) * side;
      const oz = (p.z / d) * back - (p.x / d) * side;
      void c.setLookAt(p.x + ox, p.y + radius * 1.6 + 0.4, p.z + oz, p.x, p.y, p.z, smooth);
    }
  }, [view, selected, compact, reduced, controls, registry, ride]);

  useFrame(() => {
    if (view !== 'ride') return;
    const c = controls.current;
    const entry = registry.current.get(selected);
    if (!c || !entry || entry.state === 'fell' || entry.state === 'gone') return;
    const p = drawnPosition(entry.body, ride.at);
    const angle = Math.atan2(p.x, p.z);
    let turn = angle - ride.angle;
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    ride.angle = angle;
    // Turn with the planet, so the star stays ahead and the sky wheels round instead.
    void c.rotate(turn, 0, false);
    void c.moveTo(p.x, p.y, p.z, false);
    c.update(1e-4); // Show it now. Its own turn in the frame has passed.
  });
  return null;
}

/* --------------------------------------------------------------------- Scene */

export function OrbitsLabScene({ bodies, run, mu, rate, paused, mutual, areas, view, selected, aiming, onSelect, onLaunch, onLost, ref }: Props) {
  const registry = useRef<Registry>(new Map());
  const controls = useRef<CameraControls>(null);
  const flash = useRef<(at: Vec3) => void>(() => {});
  const compact = useIsCompact();

  useEffect(() => {
    if (controls.current) controls.current.enabled = !aiming;
  }, [aiming]);

  useImperativeHandle(ref, () => ({
    setSpeed(ratio, id) {
      for (const entry of registry.current.values()) {
        if (id && entry.spec.id !== id) continue;
        if (entry.state === 'fell' || entry.state === 'gone') {
          const home = PLANETS.find((p) => p.id === entry.spec.id);
          if (!home) continue;
          const fresh = launchState(home.distance, home.angle, home.lean, mu, ratio);
          entry.body.setEnabled(true);
          entry.body.setTranslation(fresh.position, true);
          entry.body.setLinvel(toEngine(fresh.position, fresh.velocity, mu, STEP), true);
        } else {
          const at = entry.body.translation();
          entry.body.setLinvel(toEngine(at, withSpeed(at, trueVelocity(entry.body, mu), mu, ratio), mu, STEP), true);
        }
        entry.state = 'bound';
      }
    },
    motion(id) {
      const body = registry.current.get(id)?.body;
      if (!body) return null;
      const { x, y, z } = body.translation();
      return { position: { x, y, z }, velocity: trueVelocity(body, mu) };
    },
    zoom: (factor) => zoomBy(controls, factor),
    turn: (angle) => turnBy(controls, angle),
  }));

  return (
    <>
      <CameraController controls={controls} minDistance={1.6} maxDistance={70} minPolarAngle={0.001} />
      <Sun radius={STAR_RADIUS} hot="#fff4dc" cool="#ffa24a" glow="#ff9d52" corona={6} />
      <Stars count={5200} inner={90} outer={190} size={1.9} />
      <PhysicsWorld gravity={[0, 0, 0]} paused={paused} timeScale={rate}>
        <Gravity registry={registry} mu={mu} mutual={mutual} />
        {bodies.map((spec) => (
          <OrbitingBody key={`${run}-${spec.id}`} spec={spec} selected={spec.id === selected} registry={registry} mu={mu} aiming={aiming} label={view !== 'ride' && (spec.id === selected || (!compact && Boolean(spec.look)))} onSelect={onSelect} />
        ))}
        <EqualAreas registry={registry} id={selected} mu={mu} on={areas} run={run} />
        <Readings registry={registry} mu={mu} onLost={onLost} flash={flash} />
      </PhysicsWorld>
      {/* After the physics, so riding along uses this frame's position. */}
      <CameraRig view={view} registry={registry} selected={selected} controls={controls} />
      <Flash api={flash} />
      {aiming && <ProbeAim mu={mu} onLaunch={onLaunch} />}
      <Effects bloom={0.8} threshold={0.95} vignette={0.4} />
    </>
  );
}
