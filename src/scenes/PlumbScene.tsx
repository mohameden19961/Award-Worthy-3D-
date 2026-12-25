import { useFrame, useThree } from '@react-three/fiber';
import { BallCollider, CapsuleCollider, CuboidCollider, RigidBody, useRopeJoint, useSphericalJoint, type RapierRigidBody } from '@react-three/rapier';
import { useEffect, useImperativeHandle, useMemo, useRef, type Ref, type RefObject } from 'react';
import { LatheGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { Hand, useHand } from '@/components/three/Hand';
import { PhysicsWorld } from '@/components/three/PhysicsWorld';
import { drawnPosition } from '@/components/three/poses';
import { Studio } from '@/components/three/Studio';
import { playImpact } from '@/lib/audio';
import { useCursor } from '@/store/cursor';

export interface PlumbHandle {
  /** A keystroke: a small nudge, alternating sides so typing sets up a gentle swing. */
  tap: () => void;
  /** A refusal: one sharp shake. */
  shake: () => void;
}

const LINKS = 15;
const PITCH = 0.3;
const TOP = 5.4;
const BOB_REACH = 0.62; // From the last joint to the centre of the bob.
const LENGTH = LINKS * PITCH;
const FLOOR = TOP - LENGTH - BOB_REACH - 0.95;

type BodyRef = RefObject<RapierRigidBody>;

/** One ball-and-socket joint. Unmounting it cuts the line there. */
function Joint({ a, b, from, to }: { a: BodyRef; b: BodyRef; from: number; to: number }) {
  useSphericalJoint(a, b, [
    [0, from, 0],
    [0, to, 0],
  ]);
  return null;
}

/** Fifteen light links cannot hold a heavy bob rigidly on their own, so this caps the total stretch. */
function Slack({ a, b }: { a: BodyRef; b: BodyRef }) {
  useRopeJoint(a, b, [[0, 0, 0], [0, BOB_REACH, 0], LENGTH * 1.005]);
  return null;
}

/** Turned brass: a rounded shoulder, a long taper and a steel point. */
function useBob() {
  const geometry = useMemo(() => {
    const p = (x: number, y: number) => new Vector2(x, y);
    const outline = [p(0, 0.62), p(0.05, 0.62), p(0.06, 0.52), p(0.12, 0.5), p(0.13, 0.42), p(0.2, 0.4), p(0.32, 0.33), p(0.39, 0.22), p(0.41, 0.1), p(0.39, -0.02), p(0.34, -0.18), p(0.26, -0.36), p(0.17, -0.54), p(0.1, -0.66)];
    return { brass: new LatheGeometry(outline, 72), point: new LatheGeometry([p(0.1, -0.66), p(0.06, -0.74), p(0.012, -0.86), p(0, -0.88)], 48) };
  }, []);
  useEffect(
    () => () => {
      geometry.brass.dispose();
      geometry.point.dispose();
    },
    [geometry],
  );
  return geometry;
}

function Line({ cut, api, bob }: { cut: boolean; api: Ref<PlumbHandle>; bob: BodyRef }) {
  const anchor = useRef<RapierRigidBody>(null) as BodyRef;
  const links = useMemo<BodyRef[]>(() => Array.from({ length: LINKS }, () => ({ current: null }) as unknown as BodyRef), []);
  const side = useRef(1);
  const hand = useHand();
  const setCursor = useCursor((s) => s.set);
  const bobShape = useBob();

  useImperativeHandle(
    api,
    () => ({
      tap: () => {
        side.current *= -1;
        const link = links[4 + Math.floor(Math.random() * (LINKS - 5))].current;
        link?.applyImpulse({ x: 0.16 * side.current, y: 0, z: 0.05 }, true);
        bob.current?.applyImpulse({ x: 0.22 * side.current, y: 0, z: -0.06 }, true);
      },
      shake: () => {
        bob.current?.applyImpulse({ x: 5.5, y: 0.6, z: 0 }, true);
        links[7].current?.applyImpulse({ x: -1.6, y: 0, z: 0 }, true);
      },
    }),
    [bob, links],
  );

  return (
    <>
      <RigidBody ref={anchor} type="fixed" colliders={false} position={[0, TOP, 0]} />
      {links.map((link, i) => (
        <RigidBody key={i} ref={link} colliders={false} position={[0, TOP - (i + 0.5) * PITCH, 0]} linearDamping={0.5} angularDamping={1.2} canSleep={false}>
          <CapsuleCollider args={[PITCH / 2 - 0.03, 0.03]} mass={0.12} collisionGroups={0x00020000} />
          <mesh castShadow raycast={() => null}>
            <capsuleGeometry args={[0.02, PITCH, 4, 10]} />
            <meshStandardMaterial color="#dfe2f2" roughness={0.55} metalness={0.1} />
          </mesh>
        </RigidBody>
      ))}
      <Joint a={anchor} b={links[0]} from={0} to={PITCH / 2} />
      {links.slice(1).map((link, i) => (
        <Joint key={i} a={links[i]} b={link} from={-PITCH / 2} to={PITCH / 2} />
      ))}
      <RigidBody
        ref={bob}
        colliders={false}
        position={[0, TOP - LENGTH - BOB_REACH, 0]}
        linearDamping={0.12}
        angularDamping={0.8}
        canSleep={false}
        ccd
        onCollisionEnter={() => {
          const v = bob.current?.linvel();
          if (v) playImpact(Math.min(1, Math.hypot(v.x, v.y, v.z) / 8), 6);
        }}
      >
        <BallCollider args={[0.4]} position={[0, 0.1, 0]} mass={1.5} restitution={0.25} friction={0.8} />
        <BallCollider args={[0.17]} position={[0, -0.48, 0]} mass={0.4} restitution={0.2} friction={0.8} />
        <BallCollider args={[0.06]} position={[0, -0.8, 0]} mass={0.1} restitution={0.2} friction={0.8} />
        <group
          onPointerDown={(e) => bob.current && hand.grab(e, bob.current, 'Swing')}
          onPointerOver={(e) => {
            e.stopPropagation();
            if (!hand.holding()) setCursor('grab', 'Pull it');
          }}
          onPointerOut={() => !hand.holding() && setCursor('look')}
        >
          <mesh geometry={bobShape.brass} castShadow receiveShadow>
            <meshPhysicalMaterial color="#e0a552" metalness={1} roughness={0.16} clearcoat={0.4} clearcoatRoughness={0.1} />
          </mesh>
          <mesh geometry={bobShape.point} castShadow>
            <meshStandardMaterial color="#cfd3e4" metalness={1} roughness={0.14} />
          </mesh>
          {/* A generous target for fingers */}
          <mesh visible={false}>
            <sphereGeometry args={[0.8]} />
          </mesh>
        </group>
      </RigidBody>
      {!cut && (
        <>
          <Joint a={links[LINKS - 1]} b={bob} from={-PITCH / 2} to={BOB_REACH} />
          <Slack a={anchor} b={bob} />
        </>
      )}
    </>
  );
}

function Frame({ narrow }: { narrow: boolean }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useEffect(() => {
    // Narrow canvases are short, so stand back enough to keep the bob and its mark in frame.
    camera.position.set(0, narrow ? 0.35 : 0.9, narrow ? 9.4 : 11.6);
    camera.lookAt(0, narrow ? 0.35 : 0.75, 0);
    camera.updateProjectionMatrix();
  }, [camera, size, narrow]);
  return null;
}

const FLOOR_VERTEX = /* glsl */ `
varying vec2 vAt;
void main(){ vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FLOOR_FRAGMENT = /* glsl */ `
varying vec2 vAt;
uniform vec3 uBob; // x, height above the floor, z
float line(float d, float w){ float a = fwidth(d); return smoothstep(w + a, w - a, abs(d)); }
void main(){
  float r = length(vAt);
  float pool = exp(-r * r * .62);
  vec2 toBob = vAt - vec2(uBob.x, -uBob.z);
  float soft = .16 + uBob.y * .2;
  float shadow = .92 * exp(-dot(toBob, toBob) / (soft + .1)) / (1. + uBob.y * .7);
  vec3 c = vec3(.055, .05, .13) * pool * (1. - shadow);
  float ring = line(r - .64, .006) + (line(vAt.x, .005) + line(vAt.y, .005)) * step(r, .95) * .55;
  c += vec3(.26, .21, 1.) * min(ring, 1.);
  float alpha = max(pool, min(ring, 1.));
  gl_FragColor = vec4(c / max(alpha, 1e-3), alpha);
  #include <colorspace_fragment>
}`;

/** A pool of light with a target drawn in it. It fades to nothing, so the canvas has no visible edge. */
function Ground({ bob }: { bob: BodyRef }) {
  const material = useMemo(
    () => new ShaderMaterial({ vertexShader: FLOOR_VERTEX, fragmentShader: FLOOR_FRAGMENT, transparent: true, depthWrite: false, uniforms: { uBob: { value: new Vector3(0, 1, 0) } } }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    if (!bob.current) return;
    const p = drawnPosition(bob.current, material.uniforms.uBob.value);
    p.y = Math.max(0, p.y - FLOOR - 0.4);
  });
  return (
    <mesh material={material} position={[0, FLOOR, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <circleGeometry args={[4.4, 64]} />
    </mesh>
  );
}

/** A plumb line: fifteen links, sixteen joints and a brass bob, hanging from the top of the page. */
export function PlumbScene({ api, cut, narrow }: { api: Ref<PlumbHandle>; cut: boolean; narrow: boolean }) {
  const bob = useRef<RapierRigidBody>(null) as BodyRef;
  return (
    <>
      <Frame narrow={narrow} />
      {/* Warm panels: cyan light turns brass green. */}
      <Studio intensity={1.05} violet="#a99cff" cyan="#ffe3bd" rim={[0.34, 0.24, 0.3]} />
      <directionalLight position={[-3, 7, 5]} intensity={1.6} />
      <pointLight position={[2.5, 1.5, 2]} intensity={14} color="#8b7cff" />
      <PhysicsWorld>
        <Hand maxForce={90} maxThrow={9}>
          <Line cut={cut} api={api} bob={bob} />
        </Hand>
        <CuboidCollider args={[12, 0.5, 12]} position={[0, FLOOR - 0.5, 0]} friction={0.9} restitution={0.25} />
      </PhysicsWorld>
      <Ground bob={bob} />
    </>
  );
}
