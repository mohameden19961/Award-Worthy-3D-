import type { CameraControls } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  BallCollider,
  CuboidCollider,
  CylinderCollider,
  RigidBody,
  useAfterPhysicsStep,
  useBeforePhysicsStep,
  type CollisionEnterPayload,
  type RapierRigidBody,
} from '@react-three/rapier';
import { createContext, useContext, useEffect, useImperativeHandle, useMemo, useRef, type ReactNode, type Ref, type RefObject } from 'react';
import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Group,
  type Mesh,
} from 'three';
import { cameraLock, turnBy, zoomBy, type CameraHandle } from '@/components/three/camera';
import { CameraController } from '@/components/three/CameraController';
import { Cradle } from '@/components/three/Cradle';
import { Effects } from '@/components/three/Effects';
import { Hand, useHand } from '@/components/three/Hand';
import { PHYSICS_HZ, PhysicsWorld } from '@/components/three/PhysicsWorld';
import { Studio } from '@/components/three/Studio';
import { useIsCompact, useReducedMotion } from '@/hooks/useMediaQuery';
import { playImpact } from '@/lib/audio';
import type { QualityBudget } from '@/lib/quality';
import { FLOOR, restHeight, STRIKER_START, type PieceSpec, type SetupId, type ShapeId, type ToneId } from '@/physics/collisionSetups';
import { EnergyLedger, kineticEnergy, potentialEnergy } from '@/physics/energy';
import type { Vec3 } from '@/physics/vec';
import { useApp } from '@/store/app';
import { useCursor } from '@/store/cursor';
import { useCollisionTelemetry } from '@/store/telemetry';

const GRAVITY = 9.81;
const STILL: Vec3 = { x: 0, y: 0, z: 0 };
const WARM_RIM: [number, number, number] = [0.5, 0.27, 0.15];
const SUBSTEP = 1 / PHYSICS_HZ / 6;

export interface CollisionLabHandle extends CameraHandle {
  launch: (speed: number) => void;
}

interface Props {
  setup: SetupId;
  pieces: PieceSpec[];
  run: number;
  restitution: number;
  friction: number;
  /** Balls raised in the cradle. */
  lifted: number;
  next: Pick<PieceSpec, 'shape' | 'half' | 'tone'>;
  paused: boolean;
  slow: boolean;
  strobe: boolean;
  onPlace: (x: number, z: number) => void;
  ref?: Ref<CollisionLabHandle>;
}

const TONES: Record<ToneId, { color: string; metalness: number; roughness: number; clearcoat?: number }> = {
  steel: { color: '#d5d7e0', metalness: 1, roughness: 0.16 },
  copper: { color: '#ff9a62', metalness: 1, roughness: 0.2 },
  chalk: { color: '#e9e4dc', metalness: 0, roughness: 0.72 },
  ink: { color: '#4a4664', metalness: 0.35, roughness: 0.34, clearcoat: 0.8 },
};

/** Detail of the shapes in light trails, which are seen only as an outline. */
const FAINT: QualityBudget['sphere'] = [32, 20];

function createShape(shape: ShapeId, [x, y, z]: [number, number, number], [around, along]: QualityBudget['sphere']): BufferGeometry {
  if (shape === 'sphere') return new SphereGeometry(x, around, along);
  if (shape === 'cylinder') return new CylinderGeometry(x, x, y * 2, around);
  return new BoxGeometry(x * 2, y * 2, z * 2);
}

interface Parts {
  geometry: (shape: ShapeId, half: [number, number, number]) => BufferGeometry;
  material: (tone: ToneId) => MeshPhysicalMaterial;
}
const PartsContext = createContext<Parts | null>(null);

/** One copy of each shape and finish on the graphics card, however many objects use it. */
function PartsProvider({ children }: { children: ReactNode }) {
  const detail = useApp((s) => s.budget.sphere);
  const store = useMemo(() => {
    const shapes = new Map<string, BufferGeometry>();
    const finishes = new Map<ToneId, MeshPhysicalMaterial>();
    return {
      parts: {
        geometry: (shape, half) => {
          const key = `${shape}:${half.join()}`;
          let found = shapes.get(key);
          if (!found) shapes.set(key, (found = createShape(shape, half, detail)));
          return found;
        },
        material: (tone) => {
          let found = finishes.get(tone);
          if (!found) finishes.set(tone, (found = new MeshPhysicalMaterial(TONES[tone])));
          return found;
        },
      } satisfies Parts as Parts,
      dispose: () => {
        for (const item of [...shapes.values(), ...finishes.values()]) item.dispose();
        shapes.clear();
        finishes.clear();
      },
    };
  }, [detail]);
  useEffect(() => store.dispose, [store]);
  return <PartsContext value={store.parts}>{children}</PartsContext>;
}
const useParts = () => useContext(PartsContext)!;

/* -------------------------------------------------------------- Impact marks */

interface ImpactApi {
  mark: (at: Vector3, normal: Vector3, speed: number) => void;
}

const RINGS = 28;

/** A ring of light at each contact, sized by closing speed and gone in half a second. */
function Impacts({ api }: { api: RefObject<ImpactApi | null> }) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(undefined, new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false }), RINGS);
    m.frustumCulled = false;
    m.raycast = () => {};
    for (let i = 0; i < RINGS; i++) {
      m.setMatrixAt(i, new Matrix4().makeScale(0, 0, 0));
      m.setColorAt(i, new Color(0, 0, 0));
    }
    return m;
  }, []);
  const rings = useMemo(() => Array.from({ length: RINGS }, () => ({ age: 9, speed: 0, at: new Vector3(), q: new Quaternion() })), []);
  const cursor = useRef(0);
  const scratch = useMemo(() => ({ m: new Matrix4(), s: new Vector3(), z: new Vector3(0, 0, 1), c: new Color(), heat: new Color('#ffa15c') }), []);

  useImperativeHandle(api, () => ({
    mark(at, normal, speed) {
      const ring = rings[cursor.current++ % RINGS];
      ring.age = 0;
      ring.speed = speed;
      ring.at.copy(at).addScaledVector(normal, 0.01);
      ring.q.setFromUnitVectors(scratch.z, normal);
    },
  }));

  useFrame((_, delta) => {
    mesh.visible = rings.some((ring) => ring.age <= 1);
    if (!mesh.visible) return;
    rings.forEach((ring, i) => {
      if (ring.age > 1) return;
      ring.age += Math.min(delta, 0.05) * 2;
      const t = Math.min(1, ring.age);
      const size = (0.12 + Math.min(ring.speed, 12) * 0.12) * (1 - (1 - t) ** 3);
      mesh.setMatrixAt(i, scratch.m.compose(ring.at, ring.q, scratch.s.setScalar(size)));
      mesh.setColorAt(i, scratch.c.copy(scratch.heat).multiplyScalar((1 - t) ** 2 * Math.min(2.4, 0.4 + ring.speed * 0.25)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  useEffect(
    () => () => {
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  return (
    <primitive object={mesh}>
      <ringGeometry args={[0.82, 1, 48]} />
    </primitive>
  );
}

/* -------------------------------------------------------------------- Strobe */

const EXPOSURES = 220;
/** Simulated seconds between flashes, and until an exposure has faded. */
const FLASH = 0.1;
const FADE = 3.2;
const STROBE_VERTEX = /* glsl */ `
attribute float birth;
uniform float uNow;
varying vec3 vN; varying vec3 vV; varying vec3 vC;
void main(){
  vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.);
  vN = normalize(mat3(modelViewMatrix * instanceMatrix) * normal);
  float life = max(0., 1. - (uNow - birth) / ${FADE.toFixed(1)});
  vV = normalize(-p.xyz); vC = instanceColor * life * life * .8;
  gl_Position = projectionMatrix * p;
}`;
const STROBE_FRAGMENT = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vC;
void main(){
  float rim = pow(1. - abs(dot(normalize(vN), normalize(vV))), 1.8);
  gl_FragColor = vec4(vC * (rim * .9 + .035), 1.);
}`;

type Registry = Map<number, { body: RapierRigidBody; piece: PieceSpec }>;

/** One shape's exposures, oldest first. Only the live ones are kept and drawn. */
function createFilm(shape: ShapeId) {
  const geometry = createShape(shape, [1, 1, 1], FAINT);
  const birth = new InstancedBufferAttribute(new Float32Array(EXPOSURES), 1);
  geometry.setAttribute('birth', birth);
  const material = new ShaderMaterial({
    vertexShader: STROBE_VERTEX,
    fragmentShader: STROBE_FRAGMENT,
    uniforms: { uNow: { value: 0 } },
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new InstancedMesh(geometry, material, EXPOSURES);
  mesh.setColorAt(0, new Color(0, 0, 0));
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  const tracks = [mesh.instanceMatrix, mesh.instanceColor!, birth];

  const drop = (n: number) => {
    if (n === 0) return;
    for (const { array, itemSize } of tracks) array.copyWithin(0, n * itemSize, mesh.count * itemSize);
    mesh.count -= n;
  };
  return {
    mesh,
    clear: () => void (mesh.count = 0),
    expose(now: number, matrix: Matrix4, color: Color) {
      if (mesh.count === EXPOSURES) drop(1);
      const i = mesh.count++;
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
      birth.array[i] = now;
    },
    /** After a flash: forget faded exposures and send the rest to the graphics card, once. */
    develop(now: number) {
      let faded = 0;
      while (faded < mesh.count && now - birth.array[faded] > FADE) faded++;
      drop(faded);
      for (const track of tracks) {
        track.clearUpdateRanges();
        track.addUpdateRange(0, mesh.count * track.itemSize);
        track.needsUpdate = true;
      }
    },
    advance: (now: number) => void (material.uniforms.uNow.value = now),
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}

const SHAPES: ShapeId[] = ['sphere', 'box', 'cylinder'];

/**
 * One flash every tenth of a second, like a multiple-exposure photograph. The trail lives in
 * simulated time: it lengthens in slow motion and stands still when the lab is paused.
 */
function Strobe({ registry, on, run }: { registry: RefObject<Registry>; on: boolean; run: number }) {
  const films = useMemo(() => Object.fromEntries(SHAPES.map((shape) => [shape, createFilm(shape)])) as Record<ShapeId, ReturnType<typeof createFilm>>, []);
  const state = useRef({ now: 0, next: 0, m: new Matrix4(), p: new Vector3(), q: new Quaternion(), s: new Vector3(), striker: new Color('#ff8a4c'), other: new Color('#8fa0ff') }).current;

  useEffect(() => {
    for (const shape of SHAPES) films[shape].clear();
  }, [run, on, films]);
  useEffect(
    () => () => {
      for (const shape of SHAPES) films[shape].dispose();
    },
    [films],
  );

  useAfterPhysicsStep((world) => {
    state.now += world.timestep;
    if (!on || state.now < state.next) return;
    state.next = state.now + FLASH;
    for (const { body, piece } of registry.current.values()) {
      if (body.isSleeping()) continue;
      const v = body.linvel();
      if (Math.hypot(v.x, v.y, v.z) < 0.35) continue;
      const p = body.translation();
      const r = body.rotation();
      state.m.compose(state.p.set(p.x, p.y, p.z), state.q.set(r.x, r.y, r.z, r.w), state.s.fromArray(piece.half).multiplyScalar(0.98)); // Just inside the object, or the two surfaces would flicker.
      films[piece.shape].expose(state.now, state.m, piece.striker ? state.striker : state.other);
    }
    for (const shape of SHAPES) films[shape].develop(state.now);
  });
  useFrame(() => {
    for (const shape of SHAPES) films[shape].advance(state.now);
  });

  return SHAPES.map((shape) => <primitive key={shape} object={films[shape].mesh} visible={on} />);
}

/* -------------------------------------------------------------------- Pieces */

function Piece({ piece, restitution, friction, registry, impacts, velocities }: { velocities: Map<number, Vec3>; piece: PieceSpec; restitution: number; friction: number; registry: RefObject<Registry>; impacts: RefObject<ImpactApi | null> }) {
  const body = useRef<RapierRigidBody>(null);
  const hand = useHand();
  const setCursor = useCursor((s) => s.set);
  const parts = useParts();
  const { shape, half, mass } = piece;
  const label = `${mass.toFixed(1)} kg`;

  useEffect(() => {
    const entries = registry.current;
    if (body.current) entries.set(piece.id, { body: body.current, piece });
    return () => void entries.delete(piece.id);
  }, [piece, registry]);

  const onCollisionEnter = ({ manifold, flipped, other }: CollisionEnterPayload) => {
    const b = body.current;
    if (!b) return;
    const n = manifold.normal();
    // Closing speed along the line of contact, from the velocities just before this step.
    const v = velocities.get(b.handle) ?? STILL;
    const o = (other.rigidBody && velocities.get(other.rigidBody.handle)) ?? STILL;
    const speed = Math.abs((v.x - o.x) * n.x + (v.y - o.y) * n.y + (v.z - o.z) * n.z);
    const pair = other.rigidBody && !other.rigidBody.isFixed();
    if (pair && other.rigidBody!.handle < b.handle) return; // Both sides are told. One reports.
    if (speed < 0.5) return;
    playImpact(speed / 10, mass);
    const normal = new Vector3(n.x, n.y, n.z).multiplyScalar(flipped ? -1 : 1).normalize();
    const point = manifold.numSolverContacts() > 0 ? manifold.solverContactPoint(0) : b.translation();
    impacts.current?.mark(new Vector3(point.x, point.y, point.z), normal, speed);
    const { impacts: count, hardest } = useCollisionTelemetry.getState();
    useCollisionTelemetry.setState({ impacts: count + 1, hardest: Math.max(hardest, speed) });
  };

  const material = { mass, restitution, friction };
  return (
    <RigidBody
      ref={body}
      colliders={false}
      ccd
      position={piece.position}
      rotation={[0, piece.turn ?? 0, 0]}
      angularDamping={shape === 'sphere' ? 0.25 : 0.05}
      userData={{ rest: restHeight(piece) }}
      onCollisionEnter={onCollisionEnter}
    >
      {shape === 'sphere' && <BallCollider args={[half[0]]} {...material} />}
      {shape === 'box' && <CuboidCollider args={half} {...material} />}
      {shape === 'cylinder' && <CylinderCollider args={[half[1], half[0]]} {...material} />}
      <mesh
        geometry={parts.geometry(shape, half)}
        material={parts.material(piece.tone)}
        castShadow
        receiveShadow
        onPointerDown={(e) => body.current && hand.grab(e, body.current, label)}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (!hand.holding()) setCursor('grab', label);
        }}
        onPointerOut={() => !hand.holding() && setCursor('look')}
        onClick={(e) => e.stopPropagation()}
      />
    </RigidBody>
  );
}

/* -------------------------------------------------------------------- Energy */

/**
 * Follows the energy of every body through each step. The state after one step is the state
 * before the next, so it is read once per step, and once more at the start of a frame, when a
 * launch or a slider may have changed something in between.
 */
function EnergyMeter({ run, velocities }: { run: number; velocities: Map<number, Vec3> }) {
  const hand = useHand();
  const ledger = useMemo(() => new EnergyLedger(), []);
  const now = useRef({ t: 0, kinetic: 0, potential: 0, clock: 0, fresh: true }).current;
  /** Velocities read after the last step. Contacts are reported later and need the ones before it. */
  const upcoming = useMemo(() => new Map<number, Vec3>(), []);

  useEffect(() => {
    ledger.reset();
    now.t = 0;
    velocities.clear();
    upcoming.clear();
    useCollisionTelemetry.setState({ now: { t: 0, kinetic: 0, potential: 0, heat: 0 }, impacts: 0, hardest: 0, run });
  }, [run, ledger, now, velocities, upcoming]);

  const measure = (world: { forEachRigidBody: (f: (b: RapierRigidBody) => void) => void }) => {
    now.kinetic = 0;
    now.potential = 0;
    world.forEachRigidBody((body) => {
      const rest = (body.userData as { rest?: number } | undefined)?.rest;
      if (rest === undefined || !body.isDynamic()) return;
      upcoming.set(body.handle, body.linvel());
      now.kinetic += kineticEnergy(body);
      now.potential += potentialEnergy(body, GRAVITY, rest, SUBSTEP);
    });
    return now.kinetic + now.potential;
  };

  useFrame(() => {
    now.fresh = true;
  });
  useBeforePhysicsStep((world) => {
    if (now.fresh) ledger.open(measure(world));
    now.fresh = false;
    for (const [handle, v] of upcoming) velocities.set(handle, v);
  });
  useAfterPhysicsStep((world) => {
    const mechanical = measure(world);
    ledger.close(mechanical, hand.holding() !== null);
    ledger.open(mechanical);
    now.t += world.timestep;
    now.clock += world.timestep;
    if (now.clock < 0.05) return;
    now.clock = 0;
    useCollisionTelemetry.setState({ now: { t: now.t, kinetic: now.kinetic, potential: Math.max(0, now.potential), heat: ledger.heat } });
  });
  return null;
}

/* ---------------------------------------------------------------------- Room */

const WALL_FRAGMENT = /* glsl */ `
varying vec2 vUv; varying vec3 vWorld;
uniform float uFloor;
float rule(vec2 p, float width){ vec2 g = abs(fract(p - .5) - .5) / fwidth(p); return 1. - min(min(g.x, g.y) / width, 1.); }
void main(){
  vec2 p = uFloor > .5 ? vWorld.xz : vWorld.xy;
  // A photographer's measuring screen: fine squares every half metre, heavy ones every two.
  float fine = rule(p * 2., 1.1) * .16;
  float heavy = rule(p * .5, 1.7) * .5;
  float light = uFloor > .5
    ? smoothstep(10., .5, length((vWorld.xz - vec2(.4, -.6)) * vec2(.8, 1.)))
    : smoothstep(7.2, .2, length((vWorld.xy - vec2(1.4, 1.1)) * vec2(.66, 1.)));
  light *= light;
  vec3 base = vec3(.0032, .0031, .0052) + vec3(.13, .062, .034) * light;
  float ink = max(fine, heavy) * (.05 + .95 * light) * (uFloor > .5 ? .55 : 1.);
  gl_FragColor = vec4(base + vec3(1., .72, .52) * ink * .42, 1.);
  #include <colorspace_fragment>
}`;
const WALL_VERTEX = /* glsl */ `
varying vec2 vUv; varying vec3 vWorld;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

function Room({ restitution, friction, next, canPlace, onPlace }: { restitution: number; friction: number; next: Props['next']; canPlace: boolean; onPlace: Props['onPlace'] }) {
  const ghost = useRef<Mesh>(null);
  const setCursor = useCursor((s) => s.set);
  const height = next.shape === 'sphere' ? next.half[0] : next.half[1];
  const uniforms = useMemo(() => [{ uFloor: { value: 0 } }, { uFloor: { value: 1 } }], []);
  // Resized with a slider, so it is made and thrown away outside the shared set.
  const ghostShape = useMemo(() => createShape(next.shape, next.half, FAINT), [next]);
  useEffect(() => () => ghostShape.dispose(), [ghostShape]);

  const hide = () => {
    if (ghost.current) ghost.current.visible = false;
    if (useCursor.getState().mode === 'place') setCursor('look');
  };
  const inside = (p: Vector3) => Math.abs(p.x) < FLOOR.x - 0.9 && p.z > FLOOR.back + 0.9 && p.z < FLOOR.front - 0.4;
  const hover = (e: ThreeEvent<PointerEvent>) => {
    const { mode } = useCursor.getState();
    if (!canPlace || e.pointerType === 'touch' || (mode !== 'look' && mode !== 'place') || !inside(e.point)) return hide();
    setCursor('place', 'Click to place');
    ghost.current!.visible = true;
    ghost.current!.position.set(e.point.x, height, e.point.z);
  };

  return (
    <>
      <mesh position={[0, 6, FLOOR.back]} raycast={() => null}>
        <planeGeometry args={[60, 24]} />
        <shaderMaterial vertexShader={WALL_VERTEX} fragmentShader={WALL_FRAGMENT} uniforms={uniforms[0]} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 6]}
        onPointerMove={hover}
        onPointerOut={hide}
        onClick={(e) => {
          if (e.delta > 6 || !canPlace || !inside(e.point)) return;
          hide();
          onPlace(e.point.x, e.point.z);
        }}
      >
        <planeGeometry args={[60, 19]} />
        <shaderMaterial vertexShader={WALL_VERTEX} fragmentShader={WALL_FRAGMENT} uniforms={uniforms[1]} />
      </mesh>
      {/* Shadows fall on transparent sheets over the drawn screen. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 6]} receiveShadow raycast={() => null}>
        <planeGeometry args={[60, 19]} />
        <shadowMaterial opacity={0.72} />
      </mesh>
      <mesh position={[0, 6, FLOOR.back + 0.004]} receiveShadow raycast={() => null}>
        <planeGeometry args={[60, 24]} />
        <shadowMaterial opacity={0.62} />
      </mesh>
      <mesh ref={ghost} visible={false} raycast={() => null} geometry={ghostShape}>
        <meshBasicMaterial color="#ffb27a" transparent opacity={0.28} depthWrite={false} />
      </mesh>

      <RigidBody type="fixed" colliders={false} name="room">
        <CuboidCollider args={[12, 1, 12]} position={[0, -1, 0]} restitution={restitution} friction={friction} />
        <CuboidCollider args={[12, 8, 1]} position={[0, 7, FLOOR.back - 1]} restitution={restitution} friction={friction} />
        <CuboidCollider args={[12, 8, 1]} position={[0, 7, FLOOR.front + 1]} restitution={restitution} friction={friction} />
        <CuboidCollider args={[1, 8, 12]} position={[FLOOR.x + 1, 7, 0]} restitution={restitution} friction={friction} />
        <CuboidCollider args={[1, 8, 12]} position={[-FLOOR.x - 1, 7, 0]} restitution={restitution} friction={friction} />
        <CuboidCollider args={[12, 1, 12]} position={[0, 13, 0]} restitution={0} friction={friction} />
      </RigidBody>
    </>
  );
}

/** Shows where the striker will go and how fast, while it waits. */
function Aim({ registry }: { registry: RefObject<Registry> }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    const striker = [...registry.current.values()].find((e) => e.piece.striker);
    if (!group.current) return;
    const v = striker?.body.linvel();
    const p = striker?.body.translation();
    const home = p && Math.hypot(p.x - STRIKER_START[0], p.z - STRIKER_START[2]) < 0.3 && v && Math.hypot(v.x, v.y, v.z) < 0.2;
    group.current.visible = Boolean(home);
  });
  return (
    <group ref={group} position={[STRIKER_START[0] + 1, 0.012, 0]}>
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} position={[i * 0.42, 0, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} raycast={() => null}>
          <circleGeometry args={[0.13, 3]} />
          <meshBasicMaterial color="#ffb27a" transparent opacity={0.85 - i * 0.15} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------- Scene */

export function CollisionLabScene({ setup, pieces, run, restitution, friction, lifted, next, paused, slow, strobe, onPlace, ref }: Props) {
  const registry = useRef<Registry>(new Map());
  const impacts = useRef<ImpactApi>(null);
  const controls = useRef<CameraControls>(null);
  const compact = useIsCompact();
  /** A squarish window, where the panel takes a third of the width. */
  const tight = useThree((s) => s.size.width / s.size.height < 1.5) && !compact;
  const reduced = useReducedMotion();
  const cradle = setup === 'cradle';
  const shadowMap = useApp((s) => s.budget.shadowMap);
  const velocities = useMemo(() => new Map<number, Vec3>(), []);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    if (cradle) void c.setLookAt(compact ? -3 : -2.2, 2.5, tight ? 19 : 15.5, 0, compact ? 2.1 : 2.6, 0, !reduced);
    // On a tall screen, stand behind the striker and look down the lane.
    else if (compact) void c.setLookAt(-12.6, 5.6, 4.6, -0.5, 1, 0, !reduced);
    else if (tight) void c.setLookAt(-3.4, 5.7, 17.4, -0.6, 2.8, 0, !reduced);
    else void c.setLookAt(-2.6, 4.7, 12.6, -0.6, 2.6, 0, !reduced);
    void c.setFocalOffset(compact ? 0 : tight ? 2.4 : cradle ? 1.3 : 1.2, 0, 0, !reduced);
  }, [cradle, compact, tight, reduced]);

  useImperativeHandle(ref, () => ({
    launch(speed) {
      const striker = [...registry.current.values()].find((e) => e.piece.striker)?.body;
      if (!striker) return;
      const [x, y, z] = STRIKER_START;
      striker.setTranslation({ x, y, z }, true);
      striker.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      // Rolling without slipping, so friction does not brake it on the way.
      striker.setLinvel({ x: speed, y: 0, z: 0 }, true);
      striker.setAngvel({ x: 0, y: 0, z: -speed / y }, true);
    },
    zoom: (factor) => zoomBy(controls, factor),
    turn: (angle) => turnBy(controls, angle),
  }));

  return (
    <>
      <CameraController controls={controls} minDistance={4} maxDistance={20} minPolarAngle={0.35} maxPolarAngle={Math.PI * 0.485} />
      <color attach="background" args={['#08090d']} />
      <ambientLight intensity={0.2} color="#ffd9bd" />
      <spotLight key={shadowMap} position={[-9, 8.5, 6]} angle={0.62} penumbra={0.55} intensity={900} color="#fff0e2" castShadow shadow-mapSize={[shadowMap, shadowMap]} shadow-bias={-0.0004} shadow-normalBias={0.02} />
      <pointLight position={[7, 2.4, 3.6]} intensity={26} color="#ff9a5c" />
      <Studio intensity={0.62} violet="#ffd7b8" cyan="#9aa6ff" rim={WARM_RIM} />

      <PhysicsWorld gravity={[0, -GRAVITY, 0]} paused={paused} timeScale={slow ? 0.12 : 1}>
        <Hand
          maxForce={1500}
          maxThrow={16}
          paused={paused}
          {...cameraLock(controls)}
        >
          <Room restitution={restitution} friction={friction} next={next} canPlace={!cradle} onPlace={onPlace} />
          <EnergyMeter run={run} velocities={velocities} />
          <PartsProvider>
            {pieces.map((piece) => (
              <Piece key={`${run}-${piece.id}`} piece={piece} restitution={restitution} friction={friction} registry={registry} impacts={impacts} velocities={velocities} />
            ))}
          </PartsProvider>
          {cradle && (
            <Cradle
              key={`${run}-${lifted}`}
              position={[0, 0.75, 0]}
              radius={0.46}
              length={2.7}
              rail={16}
              lifted={lifted}
              angle={0.85}
              mass={2}
              restitution={restitution}
              rest
              onHit={(at, speed) => {
                impacts.current?.mark(at, new Vector3(1, 0, 0), speed);
                const t = useCollisionTelemetry.getState();
                useCollisionTelemetry.setState({ impacts: t.impacts + 1, hardest: Math.max(t.hardest, speed) });
              }}
            />
          )}
          <Strobe registry={registry} on={strobe} run={run} />
        </Hand>
      </PhysicsWorld>
      <Aim registry={registry} />
      <Impacts api={impacts} />
      <Effects bloom={0.45} threshold={1.05} vignette={0.5} />
    </>
  );
}
