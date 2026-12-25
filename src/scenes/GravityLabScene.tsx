import type { CameraControls } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  BallCollider,
  CuboidCollider,
  CylinderCollider,
  RigidBody,
  useBeforePhysicsStep,
  type RapierCollider,
  type RapierRigidBody,
} from '@react-three/rapier';
import { createContext, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref, type RefObject } from 'react';
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Matrix4,
  MeshStandardMaterial,
  ShaderMaterial,
  Sphere,
  Vector3,
  type DirectionalLight,
  type Group,
  type InstancedMesh,
  type Intersection,
  type Mesh,
  type Raycaster,
} from 'three';
import { cameraLock, turnBy, zoomBy, type CameraHandle } from '@/components/three/camera';
import { CameraController } from '@/components/three/CameraController';
import { Effects } from '@/components/three/Effects';
import { Hand, useHand } from '@/components/three/Hand';
import { createWells, Lattice, MAX_WELLS } from '@/components/three/Lattice';
import { PhysicsWorld } from '@/components/three/PhysicsWorld';
import { drawnPosition } from '@/components/three/poses';
import { Stars } from '@/components/three/Stars';
import { Studio } from '@/components/three/Studio';
import { ENVIRONMENTS, type EnvironmentId, type LabEnvironment } from '@/data/environments';
import { useIsCompact, useReducedMotion } from '@/hooks/useMediaQuery';
import { playImpact } from '@/lib/audio';
import { damp } from '@/lib/math';
import { addMutualGravity, dragForce, type Attractor } from '@/physics/forces';
import { hasStrayed, limitSpeed, MAX_THROW, type Arena } from '@/physics/guard';
import { MAX_SPHERES, sphereRadius, VOID_SOFTENING, type BodySpec } from '@/physics/gravityStudies';
import type { Vec3 } from '@/physics/vec';
import { NOISE } from '@/shaders/noise';
import { useApp } from '@/store/app';
import { useCursor } from '@/store/cursor';
import { useGravityTelemetry } from '@/store/telemetry';

const ARENA = 7.4;
/** Speed one press of an arrow key adds, in metres per second. */
const PUSH = 2.4;
/** Beyond this distance in deep space a faint pull stops spheres from leaving for good. */
const HORIZON = 13;
/** The walls are 59 m high and open at the top. A sphere that gets out is brought back. */
const LIMITS: Arena = { radius: ARENA + 1.5, floor: -4, ceiling: 58 };
const VOID_LIMITS: Arena = { radius: 48, floor: -48, ceiling: 48 };

interface Entry {
  body: RapierRigidBody;
  mass: number;
  radius: number;
  tint: number;
  /** Radius on screen, which glides toward the real one. */
  drawn: number;
}
type Registry = Map<number, Entry>;
const RegistryContext = createContext<RefObject<Registry> | null>(null);

export interface GravityLabHandle extends CameraHandle {
  nudge: (id: number, direction: [number, number, number]) => void;
  /** Where a sphere is and how it moves right now, so that it can be put back later. */
  motion: (id: number) => Pick<BodySpec, 'position' | 'velocity'> | null;
}

interface Props {
  world: EnvironmentId;
  gravity: number;
  bodies: BodySpec[];
  /** Changes whenever the experiment is restarted. */
  run: number;
  selected: number | null;
  paused: boolean;
  slow: boolean;
  vectors: boolean;
  onSelect: (id: number | null) => void;
  onAddAt: (position: [number, number, number]) => void;
  /** A sphere left the lab and was put back. */
  onReturn: () => void;
  ref?: Ref<GravityLabHandle>;
}

/* ------------------------------------------------------------------ Spheres */

const TINTS = ['#eceef6', '#8b7cff', '#49d9ff', '#7d8197', '#5b4fd0', '#d7daea'];

/** The physical half of a sphere: body, collider and sound. `Spheres` draws them all at once. */
function SphereBody({ spec, floor }: { spec: BodySpec; floor: RefObject<(spec: BodySpec) => void> }) {
  const registry = useContext(RegistryContext)!;
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);
  const radius = sphereRadius(spec.mass);
  const [initial] = useState(() => ({ radius, mass: spec.mass, position: spec.position, velocity: spec.velocity }));

  // Mass changes act on the live engine objects. The density is fixed, so the sphere grows.
  useEffect(() => {
    collider.current?.setRadius(radius);
    collider.current?.setMass(spec.mass);
    body.current?.wakeUp();
    const entry = registry.current.get(spec.id);
    if (entry) Object.assign(entry, { mass: spec.mass, radius });
    else if (body.current) registry.current.set(spec.id, { body: body.current, mass: spec.mass, radius, tint: spec.tint, drawn: radius * 0.2 });
  }, [spec, radius, registry]);
  useEffect(() => {
    const entries = registry.current;
    return () => void entries.delete(spec.id);
  }, [spec.id, registry]);

  return (
    <RigidBody
      ref={body}
      colliders={false}
      ccd
      position={initial.position}
      linearVelocity={initial.velocity}
      angularDamping={0.25}
      linearDamping={0}
      onCollisionEnter={({ other }) => {
        const v = body.current?.linvel();
        if (v) playImpact(Math.hypot(v.x, v.y, v.z) / 12, spec.mass);
        if (other.rigidBodyObject?.name === 'ground') floor.current(spec);
      }}
    >
      <BallCollider ref={collider} args={[initial.radius]} mass={initial.mass} restitution={0.55} friction={0.5} />
    </RigidBody>
  );
}

/** Every sphere in one draw call. They differ only in place, size and colour. */
function Spheres({ registry, selected, onSelect }: { registry: RefObject<Registry>; selected: number | null; onSelect: (id: number) => void }) {
  const hand = useHand();
  const setCursor = useCursor((s) => s.set);
  const detail = useApp((s) => s.budget.sphere);
  const mesh = useRef<InstancedMesh>(null);
  const ring = useRef<Mesh>(null);
  /** Which sphere each instance stands for. */
  const ids = useRef<number[]>([]);
  const s = useMemo(() => ({ at: new Vector3(), matrix: new Matrix4(), color: new Color(), ball: new Sphere(), hit: new Vector3() }), []);

  // Exact and cheap: one ray against each sphere, instead of against thousands of triangles.
  const raycast = (ray: Raycaster, hits: Intersection[]) => {
    const { current: m } = mesh;
    if (!m) return;
    ids.current.forEach((id, instanceId) => {
      const entry = registry.current.get(id);
      if (!entry) return;
      s.ball.set(drawnPosition(entry.body, s.ball.center), entry.drawn);
      if (ray.ray.intersectSphere(s.ball, s.hit)) hits.push({ distance: ray.ray.origin.distanceTo(s.hit), point: s.hit.clone(), object: m, instanceId });
    });
  };
  const under = (event: ThreeEvent<PointerEvent>) => {
    const id = ids.current[event.instanceId ?? -1];
    const entry = registry.current.get(id);
    return entry && { id, body: entry.body, label: `${entry.mass.toFixed(1)} kg` };
  };

  useFrame(({ camera }, delta) => {
    const { current: m } = mesh;
    if (!m) return;
    let i = 0;
    let recolored = false;
    let ringed = false;
    for (const [id, entry] of registry.current) {
      if (i === MAX_SPHERES) break;
      entry.drawn = damp(entry.drawn, entry.radius, 14, Math.min(delta, 0.05));
      drawnPosition(entry.body, s.at);
      m.setMatrixAt(i, s.matrix.makeScale(entry.drawn, entry.drawn, entry.drawn).setPosition(s.at));
      if (ids.current[i] !== id) {
        ids.current[i] = id;
        m.setColorAt(i, s.color.set(TINTS[entry.tint % TINTS.length]));
        recolored = true;
      }
      if (id === selected && ring.current) {
        ringed = true;
        ring.current.position.copy(s.at);
        ring.current.scale.setScalar(entry.drawn);
        ring.current.quaternion.copy(camera.quaternion);
      }
      i++;
    }
    ids.current.length = i;
    m.count = i;
    m.instanceMatrix.needsUpdate = true;
    if (recolored && m.instanceColor) m.instanceColor.needsUpdate = true;
    if (ring.current) ring.current.visible = ringed;
  });

  return (
    <>
      <instancedMesh
        ref={mesh}
        args={[undefined, undefined, MAX_SPHERES]}
        count={0}
        frustumCulled={false}
        castShadow
        receiveShadow
        raycast={raycast}
        onPointerDown={(e) => {
          const hit = under(e);
          if (!hit) return;
          onSelect(hit.id);
          hand.grab(e, hit.body, hit.label);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          const hit = under(e);
          if (hit && !hand.holding()) setCursor('grab', hit.label);
        }}
        onPointerOut={() => !hand.holding() && setCursor('look')}
        onClick={(e) => e.stopPropagation()}
      >
        <sphereGeometry args={[1, ...detail]} />
        <meshPhysicalMaterial metalness={0.92} roughness={0.2} clearcoat={0.7} clearcoatRoughness={0.15} />
      </instancedMesh>
      <mesh ref={ring} visible={false} raycast={() => null}>
        <ringGeometry args={[1.2, 1.25, 72]} />
        <meshBasicMaterial color="#f4f4f8" side={DoubleSide} toneMapped={false} />
      </mesh>
    </>
  );
}

/* ------------------------------------------------------------------- Forces */

function Forces({ world, gravity, registry }: { world: LabEnvironment; gravity: number; registry: RefObject<Registry> }) {
  const isVoid = world.id === 'void';
  /** Attractors and accelerations, reused: this runs 240 times a second. */
  const work = useRef<{ bodies: Attractor[]; pull: Vec3[] }>({ bodies: [], pull: [] });

  useBeforePhysicsStep((rapier) => {
    const h = rapier.timestep;
    const { bodies, pull } = work.current;

    if (world.air > 0) {
      for (const { body, radius } of registry.current.values()) {
        if (body.isSleeping()) continue;
        const f = dragForce(body.linvel(), radius, world.air);
        body.applyImpulse({ x: f.x * h, y: f.y * h, z: f.z * h }, false);
      }
    }
    if (!isVoid) return;

    let n = 0;
    for (const { body, mass } of registry.current.values()) {
      const at = body.translation();
      bodies[n] ??= { position: at, mass, size: VOID_SOFTENING * Math.SQRT1_2 };
      bodies[n].position = at;
      bodies[n].mass = mass;
      pull[n] ??= { x: 0, y: 0, z: 0 };
      const r = Math.hypot(at.x, at.y, at.z);
      const back = r > HORIZON ? (-(r - HORIZON) * 1.2) / r : 0;
      pull[n].x = at.x * back;
      pull[n].y = at.y * back;
      pull[n].z = at.z * back;
      n++;
    }
    bodies.length = pull.length = n;
    addMutualGravity(bodies, gravity, pull);
    let i = 0;
    for (const { body, mass } of registry.current.values()) {
      const a = pull[i++];
      const k = mass * h;
      body.applyImpulse({ x: a.x * k, y: a.y * k, z: a.z * k }, true);
    }
  });
  return null;
}

/** Drops a sphere back in over the platform when it has left the lab for good. */
function Recovery({ registry, isVoid, onReturn }: { registry: RefObject<Registry>; isVoid: boolean; onReturn: () => void }) {
  useFrame(() => {
    for (const [id, { body }] of registry.current) {
      if (!hasStrayed(body.translation(), body.linvel(), isVoid ? VOID_LIMITS : LIMITS)) continue;
      const angle = id * 2.4;
      const r = isVoid ? 7 : 2.4;
      body.setTranslation({ x: Math.cos(angle) * r, y: isVoid ? 0 : 7.5, z: Math.sin(angle) * r }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      onReturn();
    }
  });
  return null;
}

/** Publishes readings eight times a second. */
function Telemetry({ registry, selected }: { registry: RefObject<Registry>; selected: number | null }) {
  const clock = useRef(0);
  useFrame((_, delta) => {
    clock.current += delta;
    if (clock.current < 0.125) return;
    clock.current = 0;
    let fastest = 0;
    let kinetic = 0;
    for (const { body, mass } of registry.current.values()) {
      const v = body.linvel();
      const s2 = v.x * v.x + v.y * v.y + v.z * v.z;
      fastest = Math.max(fastest, Math.sqrt(s2));
      kinetic += 0.5 * mass * s2;
    }
    const pick = selected === null ? undefined : registry.current.get(selected);
    const v = pick?.body.linvel();
    useGravityTelemetry.setState({
      fastest,
      kinetic,
      selected: pick && v ? { speed: Math.hypot(v.x, v.y, v.z), height: Math.max(0, pick.body.translation().y - pick.radius) } : null,
    });
  });
  return null;
}

/** One arrow per body, drawn in a single call. Length is proportional to speed. */
function VelocityVectors({ registry, visible }: { registry: RefObject<Registry>; visible: boolean }) {
  const camera = useThree((s) => s.camera);
  const lines = useMemo(() => {
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(MAX_WELLS * 6 * 3), 3).setUsage(DynamicDrawUsage));
    const object = new LineSegments(geometry, new LineBasicMaterial({ color: new Color('#49d9ff').multiplyScalar(1.6), depthTest: false, transparent: true }));
    object.frustumCulled = false;
    object.renderOrder = 5;
    return object;
  }, []);
  useEffect(
    () => () => {
      lines.geometry.dispose();
      lines.material.dispose();
    },
    [lines],
  );
  const s = useMemo(() => ({ a: new Vector3(), b: new Vector3(), d: new Vector3(), side: new Vector3(), view: new Vector3(), back: new Vector3() }), []);
  useFrame(() => {
    lines.visible = visible;
    if (!visible) return;
    const position = lines.geometry.attributes.position as BufferAttribute;
    let i = 0;
    for (const { body } of registry.current.values()) {
      if (i >= MAX_WELLS) break;
      const v = body.linvel();
      drawnPosition(body, s.a);
      s.d.set(v.x, v.y, v.z).multiplyScalar(0.28);
      if (s.d.length() < 0.05) continue;
      s.b.copy(s.a).add(s.d);
      s.side.copy(s.d).cross(camera.getWorldDirection(s.view)).normalize().multiplyScalar(0.12);
      const back = s.back.copy(s.d).normalize().multiplyScalar(-0.22).add(s.b);
      const o = i * 6;
      position.setXYZ(o, s.a.x, s.a.y, s.a.z);
      position.setXYZ(o + 1, s.b.x, s.b.y, s.b.z);
      position.setXYZ(o + 2, s.b.x, s.b.y, s.b.z);
      position.setXYZ(o + 3, back.x + s.side.x, back.y + s.side.y, back.z + s.side.z);
      position.setXYZ(o + 4, s.b.x, s.b.y, s.b.z);
      position.setXYZ(o + 5, back.x - s.side.x, back.y - s.side.y, back.z - s.side.z);
      i++;
    }
    lines.geometry.setDrawRange(0, i * 6);
    position.needsUpdate = true;
  });
  return <primitive object={lines} />;
}

/* -------------------------------------------------------------------- World */

const DOME_VERTEX = /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const DOME_FRAGMENT = /* glsl */ `
uniform vec3 uSky; uniform vec3 uGlow; uniform float uAir; uniform float uBands; uniform float uTime;
varying vec3 vDir;
${NOISE}
void main(){
  vec3 d = normalize(vDir);
  float up = d.y + .04;
  // Air glows along the horizon. A vacuum does not.
  float haze = exp(-abs(up) * 5.5) * uAir;
  vec3 c = uSky + uGlow * haze * .42;
  if (uBands > .01) {
    float n = snoise(vec3(d.x * 1.4 + uTime * .01, d.y * 9., d.z * 1.4));
    float b = .5 + .5 * sin(d.y * 34. + n * 2.4);
    c += uGlow * b * .16 * uBands * smoothstep(-.1, .25, d.y) * smoothstep(1., .2, d.y);
  }
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const GLOW: Record<EnvironmentId, [string, number, number]> = {
  earth: ['#4f86ff', 1, 0],
  moon: ['#000000', 0, 0],
  mars: ['#d9734a', 0.85, 0],
  jupiter: ['#d8a47e', 0.8, 1],
  void: ['#8b7cff', 0.12, 0],
};

/** Sky, platform and key light. Colours glide between worlds instead of cutting. */
function World({ world, onAddAt }: { world: LabEnvironment; onAddAt: Props['onAddAt'] }) {
  const isVoid = world.id === 'void';
  const light = useRef<DirectionalLight>(null);
  const platform = useRef<Group>(null);
  const setCursor = useCursor((s) => s.set);
  const shadowMap = useApp((s) => s.budget.shadowMap);

  const { dome, ground } = useMemo(() => {
    const uniforms = {
      uDark: { value: new Color(world.floorDark) },
      uTerrain: { value: world.terrain },
    };
    const material = new MeshStandardMaterial({ color: world.floor, roughness: 0.92, metalness: 0 });
    material.userData.uniforms = uniforms;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vGround; uniform vec3 uDark; uniform float uTerrain;\n${NOISE}`)
        .replace(
          '#include <color_fragment>',
          /* glsl */ `#include <color_fragment>
          float grain = .5 + .5 * fbm(vec3(vGround.xz * .55, 2.), 5);
          float fine = .5 + .5 * snoise(vec3(vGround.xz * 7., 5.));
          diffuseColor.rgb = mix(diffuseColor.rgb, uDark, clamp(grain * uTerrain * 1.3 + fine * uTerrain * .25, 0., .85));
          // Distance rings every metre, like a target range.
          float r = length(vGround.xz);
          float ring = 1. - smoothstep(0., 1.4, abs(fract(r + .5) - .5) / fwidth(r));
          diffuseColor.rgb += ring * .05;`,
        );
    };
    return {
      ground: material,
      dome: new ShaderMaterial({
        vertexShader: DOME_VERTEX,
        fragmentShader: DOME_FRAGMENT,
        side: BackSide,
        depthWrite: false,
        uniforms: { uSky: { value: new Color(world.sky) }, uGlow: { value: new Color() }, uAir: { value: 0 }, uBands: { value: 0 }, uTime: { value: 0 } },
      }),
    };
    // Built once. The frame loop below carries it from world to world.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(
    () => () => {
      dome.dispose();
      ground.dispose();
    },
    [dome, ground],
  );

  const target = useMemo(
    () => ({
      floor: new Color(world.floor),
      dark: new Color(world.floorDark),
      sky: new Color(world.sky),
      key: new Color(world.key),
      glow: new Color(GLOW[world.id][0]),
      air: GLOW[world.id][1],
      bands: GLOW[world.id][2],
    }),
    [world],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const k = 1 - Math.exp(-3.2 * dt);
    ground.color.lerp(target.floor, k);
    ground.userData.uniforms.uDark.value.lerp(target.dark, k);
    ground.userData.uniforms.uTerrain.value = MathUtils.lerp(ground.userData.uniforms.uTerrain.value, world.terrain, k);
    const u = dome.uniforms;
    u.uSky.value.lerp(target.sky, k);
    u.uGlow.value.lerp(target.glow, k);
    u.uAir.value = MathUtils.lerp(u.uAir.value, target.air, k);
    u.uBands.value = MathUtils.lerp(u.uBands.value, target.bands, k);
    u.uTime.value += dt;
    light.current?.color.lerp(target.key, k);
    if (platform.current) {
      // The ground drops away when gravity does.
      platform.current.position.y = damp(platform.current.position.y, isVoid ? -26 : 0, isVoid ? 1.6 : 4, dt);
      platform.current.visible = platform.current.position.y > -24;
    }
  });

  const place = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > 5) return;
    event.stopPropagation();
    onAddAt([event.point.x, event.point.y + 6, event.point.z]);
  };

  return (
    <>
      <mesh material={dome} scale={70} raycast={() => null}>
        <sphereGeometry args={[1, 48, 32]} />
      </mesh>
      <ambientLight intensity={0.35} color={world.fill} />
      <directionalLight key={shadowMap} ref={light} position={[-6, 11, 6]} intensity={3} castShadow shadow-mapSize={[shadowMap, shadowMap]} shadow-bias={-0.0005} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-9, 9, 11, -9, 1, 34]} />
      </directionalLight>
      <Studio intensity={0.75} />

      <group ref={platform} position={[0, isVoid ? -26 : 0, 0]}>
        <mesh
          material={ground}
          receiveShadow
          position={[0, -0.2, 0]}
          onClick={place}
          onPointerMove={() => useCursor.getState().mode === 'look' && setCursor('place', 'Click to drop')}
          onPointerOut={() => useCursor.getState().mode === 'place' && setCursor('look')}
        >
          <cylinderGeometry args={[ARENA, ARENA, 0.4, 96]} />
        </mesh>
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[ARENA - 0.05, ARENA, 128]} />
          <meshBasicMaterial color="#8b7cff" toneMapped={false} />
        </mesh>
      </group>

      {!isVoid && (
        <RigidBody type="fixed" colliders={false} name="ground" friction={0.7} restitution={0.6}>
          <CylinderCollider args={[1, ARENA]} position={[0, -1, 0]} friction={0.7} restitution={0.6} />
        </RigidBody>
      )}
      {!isVoid && (
        <RigidBody type="fixed" colliders={false} name="wall">
          {Array.from({ length: 20 }, (_, i) => {
            const a = (i / 20) * Math.PI * 2;
            return (
              <CuboidCollider
                key={i}
                args={[0.5, 30, ARENA * 0.18]}
                position={[Math.cos(a) * (ARENA + 0.5), 29, Math.sin(a) * (ARENA + 0.5)]}
                rotation={[0, -a, 0]}
                restitution={0.5}
                friction={0.1}
              />
            );
          })}
        </RigidBody>
      )}
      <Stars count={3600} inner={34} outer={64} size={1.6} opacity={world.air > 0.1 ? 0.12 : 1} />
    </>
  );
}

/** The potential sheet under the spheres in deep space. */
function PotentialSheet({ registry, active, gravity }: { registry: RefObject<Registry>; active: boolean; gravity: number }) {
  const wells = useRef({ list: createWells(), count: 0 });
  const group = useRef<Group>(null);
  const level = useRef(0);
  const at = useMemo(() => new Vector3(), []);
  useFrame((_, delta) => {
    let i = 0;
    for (const { body, mass, radius } of registry.current.values()) {
      if (i >= MAX_WELLS) break;
      const p = drawnPosition(body, at);
      // Spheres far above or below the sheet press on it less.
      wells.current.list[i++].set(p.x, p.z, mass, Math.hypot(radius + 0.35, p.y * 0.6));
    }
    wells.current.count = i;
    level.current = damp(level.current, active ? 1 : 0, 2.5, Math.min(delta, 0.05));
    if (group.current) group.current.visible = level.current > 0.02;
  });
  return (
    <group ref={group} position={[0, -2.6, 0]}>
      <Lattice wells={wells} size={46} lines={70} depth={5} strength={0.035 * gravity} opacity={active ? 0.75 : 0} />
    </group>
  );
}

/* -------------------------------------------------------------------- Scene */

export function GravityLabScene({ world, gravity, bodies, run, selected, paused, slow, vectors, onSelect, onAddAt, onReturn, ref }: Props) {
  const environment = ENVIRONMENTS[world];
  const isVoid = world === 'void';
  const registry = useRef<Registry>(new Map());
  const controls = useRef<CameraControls>(null);
  const compact = useIsCompact();
  const reduced = useReducedMotion();
  const time = useRef(0);
  const landed = useRef(new Set<number>());
  const onFloor = useRef((spec: BodySpec) => {
    if (landed.current.has(spec.id)) return;
    landed.current.add(spec.id);
    const { landings } = useGravityTelemetry.getState();
    useGravityTelemetry.setState({ landings: [...landings, { mass: spec.mass, time: time.current }] });
  });

  useEffect(() => {
    time.current = 0;
    landed.current.clear();
    useGravityTelemetry.setState({ landings: [] });
  }, [run]);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const far = compact ? 1.42 : 1;
    if (isVoid) void c.setLookAt(0, 7.5 * far, 15 * far, 0, 0, 0, !reduced);
    else void c.setLookAt(0, 5.4 * far, 14 * far, 0, compact ? 2 : 3, 0, !reduced);
    // Shift the picture left so the instrument panel does not cover the experiment.
    void c.setFocalOffset(compact ? 0 : 1.7, compact ? 1.4 : 0, 0, false);
  }, [isVoid, compact, reduced]);

  useImperativeHandle(
    ref,
    () => ({
      nudge: (id, [x, y, z]) => {
        const entry = registry.current.get(id);
        if (!entry) return;
        const v = entry.body.linvel();
        entry.body.setLinvel(limitSpeed({ x: v.x + x * PUSH, y: v.y + y * PUSH, z: v.z + z * PUSH }, MAX_THROW), true);
      },
      motion: (id) => {
        const body = registry.current.get(id)?.body;
        if (!body) return null;
        const p = body.translation();
        const v = body.linvel();
        return { position: [p.x, p.y, p.z], velocity: [v.x, v.y, v.z] };
      },
      zoom: (factor) => zoomBy(controls, factor),
      turn: (angle) => turnBy(controls, angle),
    }),
    [],
  );

  return (
    <RegistryContext value={registry}>
      <CameraController controls={controls} minDistance={5} maxDistance={30} minPolarAngle={0.15} maxPolarAngle={isVoid ? Math.PI * 0.85 : Math.PI * 0.49} />
      <PhysicsWorld gravity={[0, isVoid ? 0 : -gravity, 0]} paused={paused} timeScale={slow ? 0.2 : 1}>
        <SimClock time={time} />
        <Hand
          maxForce={1400}
          maxThrow={MAX_THROW}
          paused={paused}
          {...cameraLock(controls)}
        >
          <World world={environment} onAddAt={onAddAt} />
          {bodies.map((spec) => (
            <SphereBody key={spec.id} spec={spec} floor={onFloor} />
          ))}
          <Spheres registry={registry} selected={selected} onSelect={onSelect} />
        </Hand>
        <Forces world={environment} gravity={gravity} registry={registry} />
        <Recovery registry={registry} isVoid={isVoid} onReturn={onReturn} />
      </PhysicsWorld>
      <PotentialSheet registry={registry} active={isVoid} gravity={gravity} />
      <VelocityVectors registry={registry} visible={vectors} />
      <Telemetry registry={registry} selected={selected} />
      <Effects bloom={0.45} threshold={1.05} vignette={0.45} />
    </RegistryContext>
  );
}

function SimClock({ time }: { time: RefObject<number> }) {
  useBeforePhysicsStep((world) => {
    time.current += world.timestep;
  });
  return null;
}
