import { useFrame, useThree } from '@react-three/fiber';
import { BallCollider, RigidBody, useBeforePhysicsStep, type RapierRigidBody } from '@react-three/rapier';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  LineBasicMaterial,
  LineLoop,
  Matrix4,
  Plane,
  Raycaster,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
} from 'three';
import { Cradle } from '@/components/three/Cradle';
import { Effects } from '@/components/three/Effects';
import { Hand } from '@/components/three/Hand';
import { createWells, Lattice, latticeHeight } from '@/components/three/Lattice';
import { PhysicsWorld } from '@/components/three/PhysicsWorld';
import { Planet, Sun, type PlanetLook } from '@/components/three/Planet';
import { drawnPosition } from '@/components/three/poses';
import { Stars } from '@/components/three/Stars';
import { Studio } from '@/components/three/Studio';
import { useAmbient } from '@/hooks/useMediaQuery';
import { damp, TAU } from '@/lib/math';
import { gravityAcceleration } from '@/physics/forces';
import { circularSpeed, trueAnomaly } from '@/physics/kepler';
import { vec } from '@/physics/vec';
import { useApp } from '@/store/app';

/* ------------------------------------------------------------------ Gravity */

const SHEET = { strength: 1.5, depth: 4.2 };
const HEAVY = { mass: 4.2, radius: 0.92, mu: 17 };
const MARBLES = [
  { r: 2.6, size: 0.17, color: '#49d9ff', phase: 0.4 },
  { r: 3.5, size: 0.24, color: '#f4f4f8', phase: 2.2 },
  { r: 4.4, size: 0.15, color: '#8b7cff', phase: 4.1 },
  { r: 5.2, size: 0.28, color: '#c9cdf0', phase: 5.4 },
  { r: 6.3, size: 0.2, color: '#49d9ff', phase: 1.3 },
  { r: 7.4, size: 0.34, color: '#8b7cff', phase: 3.2 },
];

function Marbles({ wells, heavy }: { wells: React.RefObject<{ list: ReturnType<typeof createWells>; count: number }>; heavy: Vector3 }) {
  const bodies = useRef<Array<RapierRigidBody | null>>([]);
  const mesh = useRef<InstancedMesh>(null);
  const matrix = useMemo(() => new Matrix4(), []);
  const at = useMemo(() => new Vector3(), []);

  useLayoutEffect(() => {
    MARBLES.forEach((m, i) => mesh.current?.setColorAt(i, new Color(m.color)));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, []);

  useBeforePhysicsStep((world) => {
    const h = world.timestep;
    for (const body of bodies.current) {
      if (!body) continue;
      const p = body.translation();
      const v = body.linvel();
      const a = gravityAcceleration(p, vec(heavy.x, 0, heavy.z), HEAVY.mu, 0.5);
      // Thrust that nudges each marble back toward a circular path after a disturbance.
      const dx = p.x - heavy.x;
      const dz = p.z - heavy.z;
      const r = Math.max(0.6, Math.hypot(dx, dz));
      const wanted = circularSpeed(HEAVY.mu, r);
      const k = 0.5;
      a.x += k * ((-dz / r) * wanted - v.x) + (r > 9 ? (-dx / r) * 3 : 0);
      a.z += k * ((dx / r) * wanted - v.z) + (r > 9 ? (-dz / r) * 3 : 0);
      const m = body.mass() * h;
      body.applyImpulse({ x: a.x * m, y: 0, z: a.z * m }, true);
    }
  });

  useFrame(() => {
    if (!mesh.current) return;
    bodies.current.forEach((body, i) => {
      if (!body) return;
      const p = drawnPosition(body, at);
      const { size } = MARBLES[i];
      wells.current.list[i + 1].set(p.x, p.z, size * 0.7, size);
      const y = latticeHeight(wells.current.list, 1, p.x, p.z, SHEET.strength, SHEET.depth) + size;
      mesh.current!.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(p.x, y, p.z));
    });
    wells.current.count = MARBLES.length + 1;
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      {MARBLES.map((m, i) => {
        const v = circularSpeed(HEAVY.mu, m.r);
        return (
          <RigidBody
            key={i}
            ref={(b) => void (bodies.current[i] = b)}
            position={[Math.cos(m.phase) * m.r, 0, Math.sin(m.phase) * m.r]}
            linearVelocity={[-Math.sin(m.phase) * v, 0, Math.cos(m.phase) * v]}
            enabledTranslations={[true, false, true]}
            canSleep={false}
          >
            <BallCollider args={[m.size]} mass={m.size} restitution={0.8} />
          </RigidBody>
        );
      })}
      <instancedMesh ref={mesh} args={[undefined, undefined, MARBLES.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 32, 24]} />
        <meshPhysicalMaterial metalness={0.9} roughness={0.2} clearcoat={0.5} />
      </instancedMesh>
    </>
  );
}

/** A heavy sphere follows the pointer across the sheet. Marbles fall around it. */
export function GravityPreviewScene() {
  const wells = useRef({ list: createWells(), count: 1 });
  const heavy = useRef<Mesh>(null);
  const collider = useRef<RapierRigidBody>(null);
  const spot = useMemo(() => new Vector3(1.5, 0, 0), []);
  const tools = useMemo(() => ({ ray: new Raycaster(), plane: new Plane(new Vector3(0, 1, 0), 0), hit: new Vector3(), moved: false }), []);
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const detail = useApp((s) => s.budget.sphere);

  useEffect(() => {
    const el = gl.domElement;
    const on = () => (tools.moved = true);
    const off = () => (tools.moved = false);
    el.addEventListener('pointermove', on);
    el.addEventListener('pointerleave', off);
    return () => {
      el.removeEventListener('pointermove', on);
      el.removeEventListener('pointerleave', off);
    };
  }, [gl, tools]);

  const ambient = useAmbient();
  useFrame(({ pointer, clock, size }, delta) => {
    const dt = Math.min(delta, 0.05);
    const portrait = size.width < size.height;
    const t = clock.elapsedTime * 0.22 * ambient;
    let x = (portrait ? 0 : 3.2) + Math.sin(t) * 1.8;
    let z = Math.sin(t * 1.7) * 1.4;
    if (tools.moved) {
      tools.ray.setFromCamera(pointer, camera);
      if (tools.ray.ray.intersectPlane(tools.plane, tools.hit)) {
        x = Math.min(9, Math.max(-9, tools.hit.x));
        z = Math.min(6, Math.max(-9, tools.hit.z));
      }
    }
    spot.x = damp(spot.x, x, 2.6, dt);
    spot.z = damp(spot.z, z, 2.6, dt);
    wells.current.list[0].set(spot.x, spot.z, HEAVY.mass, 0.9);
    const y = latticeHeight(wells.current.list, 1, spot.x, spot.z, SHEET.strength, SHEET.depth) + HEAVY.radius;
    heavy.current?.position.set(spot.x, y, spot.z);
    collider.current?.setNextKinematicTranslation({ x: spot.x, y: 0, z: spot.z });
    camera.position.set(0, portrait ? 9 : 5.6, portrait ? 17 : 12.5);
    camera.lookAt(0, portrait ? -1 : -0.4, 0);
  });

  return (
    <>
      <fog attach="fog" args={['#08090d', 12, 34]} />
      <directionalLight position={[-6, 9, 4]} intensity={2} color="#e6e8ff" />
      <Studio intensity={0.9} />
      <Lattice wells={wells} size={44} lines={72} {...SHEET} />
      <mesh ref={heavy}>
        <sphereGeometry args={[HEAVY.radius, ...detail]} />
        <meshPhysicalMaterial color="#b9bdd2" metalness={1} roughness={0.12} clearcoat={1} />
      </mesh>
      <PhysicsWorld gravity={[0, 0, 0]} hz={60} paused={ambient === 0}>
        <RigidBody ref={collider} type="kinematicPosition">
          <BallCollider args={[HEAVY.radius]} />
        </RigidBody>
        <Marbles wells={wells} heavy={spot} />
      </PhysicsWorld>
      <Stars count={1800} inner={20} outer={60} cap={1.1} opacity={0.7} />
      <Effects bloom={0.8} threshold={0.9} />
    </>
  );
}

/* ---------------------------------------------------------------- Collision */

/** A working Newton's cradle. Pull a ball back and let it go. */
export function CollisionPreviewScene() {
  const { width, height } = useThree((s) => s.size);
  const camera = useThree((s) => s.camera);
  const shadowMap = useApp((s) => Math.min(1024, s.budget.shadowMap));
  useEffect(() => {
    const wide = width / height > 1;
    camera.position.set(-3.6, 1.7, wide ? 9 : 13);
    camera.lookAt(-0.35, 1.05, 0);
  }, [camera, width, height]);
  return (
    <>
      <ambientLight intensity={0.12} />
      <spotLight key={shadowMap} position={[-5, 9, 6]} angle={0.42} penumbra={0.7} intensity={520} color="#f2f3ff" castShadow shadow-mapSize={[shadowMap, shadowMap]} shadow-bias={-0.0004} />
      <Studio intensity={0.75} violet="#d8d4ff" />
      <PhysicsWorld>
        <Hand maxForce={60} maxThrow={8}>
          <Cradle radius={0.44} length={2.75} rail={14} />
        </Hand>
      </PhysicsWorld>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.72, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#20232f" roughness={0.5} metalness={0.35} />
      </mesh>
      <fog attach="fog" args={['#08090d', 11, 22]} />
      <Effects bloom={0.3} threshold={1.1} vignette={0.55} />
    </>
  );
}

/* ------------------------------------------------------------------- Orbits */

const MU = 9;
const WORLDS: Array<{ a: number; e: number; w: number; r: number; m0: number; look: PlanetLook }> = [
  { a: 2.1, e: 0.12, w: 0.4, r: 0.17, m0: 1, look: { kind: 'lava', colors: ['#2a1b22', '#4a2a2c', '#ff6a2b'], seed: 3 } },
  { a: 3.5, e: 0.28, w: 2.1, r: 0.3, m0: 4, look: { kind: 'terra', colors: ['#1d5fae', '#4b6b46', '#a48d68'], air: '#5aa8ff', seed: 2.2 } },
  { a: 5.4, e: 0.52, w: 3.6, r: 0.24, m0: 2.4, look: { kind: 'rock', colors: ['#5b2f28', '#b0633f', '#e0a97e'], air: '#6b3a2c', seed: 5 } },
  { a: 8.2, e: 0.08, w: 1, r: 0.72, m0: 5.2, look: { kind: 'gas', colors: ['#6a5fb8', '#c7bfe6', '#f0ddc6'], air: '#6a62c8', seed: 1, ring: { inner: 1.35, outer: 2.25, opacity: 0.85, colors: ['#6f6a96', '#d9d3ec'] } } },
];

function KeplerWorld({ world }: { world: (typeof WORLDS)[number] }) {
  const { a, e, w, r, m0, look } = world;
  const group = useRef<Group>(null);
  const wedge = useRef<Mesh>(null);
  const place = (mean: number, out: Vector3) => {
    const nu = trueAnomaly(((mean + Math.PI) % TAU) - Math.PI, e);
    const rad = (a * (1 - e * e)) / (1 + e * Math.cos(nu));
    return out.set(Math.cos(nu + w) * rad, 0, -Math.sin(nu + w) * rad);
  };

  const path = useMemo(() => {
    const points: Vector3[] = [];
    for (let i = 0; i < 180; i++) {
      const nu = (i / 180) * TAU;
      const rad = (a * (1 - e * e)) / (1 + e * Math.cos(nu));
      points.push(new Vector3(Math.cos(nu + w) * rad, 0, -Math.sin(nu + w) * rad));
    }
    return new LineLoop(new BufferGeometry().setFromPoints(points), new LineBasicMaterial({ color: '#5d6fa8', transparent: true, opacity: 0.6 }));
  }, [a, e, w]);

  // A sector swept in a fixed share of the period. Its area never changes; its shape does.
  const SLICES = 24;
  const sector = useMemo(() => {
    const index: number[] = [];
    for (let i = 0; i < SLICES; i++) index.push(0, i + 1, i + 2);
    return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array((SLICES + 2) * 3), 3)).setIndex(index);
  }, []);
  useEffect(
    () => () => {
      path.geometry.dispose();
      path.material.dispose();
      sector.dispose();
    },
    [path, sector],
  );

  const scratch = useMemo(() => new Vector3(), []);
  const ambient = useAmbient();
  useFrame(({ clock }) => {
    const n = Math.sqrt(MU / a ** 3);
    const mean = m0 + clock.elapsedTime * n * ambient;
    if (group.current) place(mean, group.current.position);
    if (!wedge.current) return;
    const position = sector.attributes.position as BufferAttribute;
    for (let i = 0; i <= SLICES; i++) {
      place(mean - (TAU / 9) * (1 - i / SLICES), scratch);
      position.setXYZ(i + 1, scratch.x, scratch.y, scratch.z);
    }
    position.needsUpdate = true;
  });

  return (
    <>
      <primitive object={path} />
      {e > 0.2 && (
        <mesh ref={wedge} geometry={sector} frustumCulled={false}>
          <meshBasicMaterial color="#49d9ff" transparent opacity={0.13} side={DoubleSide} depthWrite={false} />
        </mesh>
      )}
      <group ref={group}>
        <Planet look={look} radius={r} segments={48} octaves={3} sunIntensity={2.6} ambient={0.075} />
      </group>
    </>
  );
}

/** Kepler's equation solved every frame, with two sectors showing equal areas in equal times. */
export function OrbitsPreviewScene() {
  const system = useRef<Group>(null);
  useFrame(({ camera, pointer, size }, delta) => {
    const dt = Math.min(delta, 0.05);
    const portrait = size.width < size.height;
    camera.position.set(0, portrait ? 17 : 8.5, portrait ? 18 : 13.5);
    camera.lookAt(portrait ? 0 : -1.6, 0, portrait ? 1.6 : 0.6);
    if (system.current) {
      system.current.rotation.x = damp(system.current.rotation.x, pointer.y * 0.28, 2, dt);
      system.current.rotation.z = damp(system.current.rotation.z, -pointer.x * 0.2, 2, dt);
    }
  });
  return (
    <>
      <group ref={system}>
        <Sun radius={0.62} hot="#fff4dc" cool="#ffa24a" glow="#ff9d52" corona={7} />
        {WORLDS.map((w) => (
          <KeplerWorld key={w.a} world={w} />
        ))}
      </group>
      <Stars count={3600} inner={24} outer={70} />
      <Effects bloom={0.9} threshold={0.95} />
    </>
  );
}
