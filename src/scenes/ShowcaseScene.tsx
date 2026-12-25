import { useFrame, useThree } from '@react-three/fiber';
import {
  BallCollider,
  CoefficientCombineRule,
  CuboidCollider,
  RigidBody,
  useBeforePhysicsStep,
  type RapierRigidBody,
} from '@react-three/rapier';
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref, type RefObject } from 'react';
import { MathUtils, PerspectiveCamera } from 'three';
import { Effects } from '@/components/three/Effects';
import { Hand, useHand } from '@/components/three/Hand';
import { PhysicsWorld } from '@/components/three/PhysicsWorld';
import { Studio } from '@/components/three/Studio';
import { SPECIMENS, type Specimen } from '@/data/materials';
import { playImpact } from '@/lib/audio';
import { clamp, mulberry32 } from '@/lib/math';
import { useApp } from '@/store/app';
import { useCursor } from '@/store/cursor';

export interface ShowcaseHandle {
  toss: () => void;
  reset: () => void;
}

const FOV = 24;
const DISTANCE = 18;
const DEPTH = 1.7;

function Material({ specimen, transmission, radius }: { specimen: Specimen; transmission: boolean; radius: number }) {
  const { color, metalness, roughness, clearcoat = 0, glass } = specimen;
  if (glass) {
    return transmission ? (
      <meshPhysicalMaterial
        color={color}
        metalness={0}
        roughness={roughness}
        transmission={specimen.id === 'ice' ? 0.72 : 1}
        thickness={radius * 1.6}
        ior={specimen.id === 'ice' ? 1.31 : 1.5}
        clearcoat={1}
        envMapIntensity={1.5}
      />
    ) : (
      <meshPhysicalMaterial color={color} metalness={0.1} roughness={roughness} transparent opacity={0.38} clearcoat={1} envMapIntensity={1.8} />
    );
  }
  return <meshPhysicalMaterial color={color} metalness={metalness} roughness={roughness} clearcoat={clearcoat} clearcoatRoughness={0.12} />;
}

function Ball({ specimen, radius, start, bodyRef }: { specimen: Specimen; radius: number; start: [number, number, number]; bodyRef: (body: RapierRigidBody | null) => void }) {
  const hand = useHand();
  const body = useRef<RapierRigidBody>(null);
  const setCursor = useCursor((s) => s.set);
  const tier = useApp((s) => s.tier);
  const detail = useApp((s) => s.budget.sphere);
  const mass = specimen.density * (4 / 3) * Math.PI * radius ** 3;
  const label = `${specimen.name}, ${specimen.density} g/cm³`;

  return (
    <RigidBody
      ref={(instance) => {
        body.current = instance;
        bodyRef(instance);
      }}
      position={start}
      ccd
      linearDamping={0.04}
      angularDamping={0.35}
      onCollisionEnter={({ other }) => {
        const v = body.current?.linvel();
        const o = other.rigidBody?.linvel() ?? { x: 0, y: 0, z: 0 };
        if (v) playImpact(Math.hypot(v.x - o.x, v.y - o.y, v.z - o.z) / 14, mass);
      }}
    >
      <BallCollider args={[radius]} mass={mass} restitution={specimen.bounce} friction={specimen.grip} />
      <mesh
        castShadow
        receiveShadow
        onPointerDown={(e) => body.current && hand.grab(e, body.current, label)}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (!hand.holding()) setCursor('grab', label);
        }}
        onPointerOut={() => !hand.holding() && setCursor('look')}
      >
        <sphereGeometry args={[radius, ...detail]} />
        <Material specimen={specimen} transmission={tier === 'high' || tier === 'ultra'} radius={radius} />
      </mesh>
    </RigidBody>
  );
}

/**
 * Scrolling accelerates the page, and the container with it. In the container's own
 * frame that is an inertial force, so the spheres slosh against the scroll.
 */
function ScrollInertia({ bodies }: { bodies: RefObject<Array<RapierRigidBody | null>> }) {
  const state = useRef({ y: 0, v: 0, a: 0, unitsPerPixel: 0.01 });
  const size = useThree((s) => s.size);
  useFrame((_, delta) => {
    const s = state.current;
    s.unitsPerPixel = (2 * DISTANCE * Math.tan(MathUtils.degToRad(FOV / 2))) / size.height;
    const dt = Math.max(delta, 1 / 240);
    const y = window.scrollY;
    const v = s.y ? ((y - s.y) / dt) * s.unitsPerPixel : 0;
    s.a = clamp((v - s.v) / dt, -260, 260) * 0.16;
    s.v = v;
    s.y = y;
  });
  useBeforePhysicsStep((world) => {
    const { a } = state.current;
    if (Math.abs(a) < 2) return;
    for (const body of bodies.current) {
      if (body) body.applyImpulse({ x: 0, y: a * body.mass() * world.timestep, z: 0 }, true);
    }
  });
  return null;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Measures page elements marked `data-solid` and returns them as boxes in world units.
 * The headline and the controls become furniture the spheres can land on.
 */
function useSolids(section: RefObject<HTMLElement | null>, halfH: number) {
  const canvas = useThree((s) => s.gl.domElement);
  const [boxes, setBoxes] = useState<Box[]>([]);
  useEffect(() => {
    const host = section.current;
    if (!host) return;
    const items = Array.from(host.querySelectorAll<HTMLElement>('[data-solid], [data-solid-lines] [data-line]'));
    const measure = () => {
      const frame = canvas.getBoundingClientRect();
      const unit = (2 * halfH) / frame.height;
      const next = items.map((el) => {
        const r = el.getBoundingClientRect();
        // Display lines carry empty space above and below the capitals. Trim to the ink.
        const trim = el.hasAttribute('data-line') ? r.height * 0.12 : 0;
        return {
          x: (r.left + r.width / 2 - frame.left - frame.width / 2) * unit,
          y: -(r.top + r.height / 2 - frame.top - frame.height / 2) * unit,
          w: (r.width / 2) * unit,
          h: (r.height / 2 - trim) * unit,
        };
      });
      setBoxes((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    const observer = new ResizeObserver(measure);
    items.forEach((el) => observer.observe(el));
    observer.observe(canvas);
    measure();
    return () => observer.disconnect();
  }, [canvas, halfH, section]);
  return boxes;
}

interface Props {
  gravity: number;
  /** Section whose `data-solid` elements the spheres collide with. */
  section: RefObject<HTMLElement | null>;
  ref?: Ref<ShowcaseHandle>;
}

export function ShowcaseScene({ gravity, section, ref }: Props) {
  const camera = useThree((s) => s.camera);
  const { width, height } = useThree((s) => s.size);
  const aspect = width / height;
  const halfH = DISTANCE * Math.tan(MathUtils.degToRad(FOV / 2));
  const halfW = halfH * aspect;
  const portrait = aspect < 0.9;
  const radius = portrait ? halfW * 0.21 : clamp(halfW * 0.125, 0.5, 0.86);
  const solids = useSolids(section, halfH);
  const bodies = useRef<Array<RapierRigidBody | null>>([]);

  useEffect(() => {
    const c = camera as PerspectiveCamera;
    c.position.set(0, 0, DISTANCE);
    c.lookAt(0, 0, 0);
  }, [camera]);

  const starts = useMemo(() => {
    const random = mulberry32(11);
    // Start below the copy on phones, to the right of it on wide screens.
    const left = portrait ? -halfW : -halfW * 0.02;
    const span = halfW - left;
    const top = portrait ? halfH * 0.12 : halfH * 0.5;
    const columns = Math.max(2, Math.floor(span / (radius * 2.2)));
    return SPECIMENS.map((_, i): [number, number, number] => {
      const col = i % columns;
      const row = Math.floor(i / columns);
      return [
        left + ((col + 0.5) / columns) * span + (random() - 0.5) * 0.12,
        top - row * radius * 2.15,
        (random() - 0.5) * 0.6,
      ];
    });
  }, [halfH, halfW, radius, portrait]);

  useImperativeHandle(
    ref,
    () => ({
      toss: () => {
        bodies.current.forEach((body, i) => {
          if (!body) return;
          const m = body.mass();
          const side = ((i * 37) % 11) / 5.5 - 1;
          body.applyImpulse({ x: side * 7 * m, y: (9 + ((i * 13) % 5)) * m, z: 0 }, true);
          body.applyTorqueImpulse({ x: 0, y: 0, z: -side * m }, true);
        });
      },
      reset: () => {
        bodies.current.forEach((body, i) => {
          if (!body) return;
          const [x, y, z] = starts[i];
          body.setTranslation({ x, y, z }, true);
          body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        });
      },
    }),
    [starts],
  );

  const shadowMap = useApp((s) => Math.min(1024, s.budget.shadowMap));
  const wall = 2;
  const edge = { friction: 0.6, restitution: 0.6, frictionCombineRule: CoefficientCombineRule.Average };

  return (
    <>
      <ambientLight intensity={0.25} color="#aab0ff" />
      <directionalLight key={shadowMap} position={[-4, 9, 9]} intensity={2.6} color="#eef0ff" castShadow shadow-mapSize={[shadowMap, shadowMap]} shadow-bias={-0.0005} shadow-normalBias={0.03}>
        <orthographicCamera attach="shadow-camera" args={[-halfW - 2, halfW + 2, halfH + 2, -halfH - 2, 1, 30]} />
      </directionalLight>
      <pointLight position={[halfW, -halfH + 1, 5]} color="#8b7cff" intensity={40} distance={16} />
      <Studio intensity={0.9} violet="#b3a8ff" />

      {/* The back plate catches shadows, which is what tells you how high a sphere is. */}
      <mesh position={[0, 0, -DEPTH]} receiveShadow>
        <planeGeometry args={[halfW * 3, halfH * 3]} />
        <meshStandardMaterial color="#1a1d2b" roughness={0.78} metalness={0.15} />
      </mesh>

      <PhysicsWorld gravity={[0, -gravity, 0]} hz={120}>
        <Hand maxForce={radius ** 3 * 5200}>
          <RigidBody key={`${halfW.toFixed(1)}-${halfH.toFixed(1)}`} type="fixed" colliders={false}>
            <CuboidCollider args={[halfW * 2, wall, 4]} position={[0, -halfH - wall, 0]} {...edge} />
            <CuboidCollider args={[halfW * 2, wall, 4]} position={[0, halfH + wall, 0]} {...edge} />
            <CuboidCollider args={[wall, halfH * 2, 4]} position={[-halfW - wall, 0, 0]} {...edge} />
            <CuboidCollider args={[wall, halfH * 2, 4]} position={[halfW + wall, 0, 0]} {...edge} />
            <CuboidCollider args={[halfW * 2, halfH * 2, wall]} position={[0, 0, -DEPTH - wall]} friction={0.05} restitution={0.4} />
            <CuboidCollider args={[halfW * 2, halfH * 2, wall]} position={[0, 0, DEPTH + wall]} friction={0} restitution={0.4} />
          </RigidBody>
          {solids.map((box, i) => (
            <RigidBody key={`${i}:${box.x.toFixed(2)}:${box.y.toFixed(2)}:${box.w.toFixed(2)}:${box.h.toFixed(2)}`} type="fixed" colliders={false} position={[box.x, box.y, 0]}>
              <CuboidCollider args={[box.w, box.h, 4]} friction={0.4} restitution={0.5} />
            </RigidBody>
          ))}
          {SPECIMENS.map((specimen, i) => (
            <Ball
              key={`${specimen.id}-${radius.toFixed(2)}`}
              specimen={specimen}
              radius={radius}
              start={starts[i]}
              bodyRef={(body) => {
                bodies.current[i] = body;
              }}
            />
          ))}
        </Hand>
        <ScrollInertia bodies={bodies} />
      </PhysicsWorld>
      <Effects bloom={0.35} threshold={1.1} vignette={0.35} />
    </>
  );
}
