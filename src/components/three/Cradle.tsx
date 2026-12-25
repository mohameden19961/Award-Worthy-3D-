import { useFrame } from '@react-three/fiber';
import { BallCollider, CoefficientCombineRule, RigidBody, useBeforePhysicsStep, useRevoluteJoint, type RapierRigidBody } from '@react-three/rapier';
import { useMemo, useRef, type RefObject } from 'react';
import { Quaternion, Vector3, type Mesh } from 'three';
import { playImpact } from '@/lib/audio';
import { useApp } from '@/store/app';
import { useCursor } from '@/store/cursor';
import { useHand } from './Hand';
import { drawnPosition } from './poses';

interface Props {
  position?: [number, number, number];
  radius?: number;
  length?: number;
  count?: number;
  /** How many balls start raised, and by what angle. */
  lifted?: number;
  angle?: number;
  restitution?: number;
  mass?: number;
  color?: string;
  /** Length of the two rails the strings hang from. */
  rail?: number;
  /** Tag the balls for the energy meter, with the lowest point of the swing as zero height. */
  rest?: boolean;
  onHit?: (at: Vector3, speed: number) => void;
}

/**
 * The balls must not quite touch. With contact at rest a rigid-body solver shares the
 * blow across all five. Across this gap it resolves one pair at a time, as steel does.
 */
const GAP = 0.01;

function Pendulum({
  x,
  props,
  raised,
}: {
  x: number;
  raised: boolean;
  props: Required<Pick<Props, 'radius' | 'length' | 'angle' | 'restitution' | 'mass' | 'color'>> & Pick<Props, 'onHit'> & { floor?: number };
}) {
  const { radius, length, angle, restitution, mass, color, onHit, floor } = props;
  const anchor = useRef<RapierRigidBody>(null);
  const bob = useRef<RapierRigidBody>(null);
  const strings = useRef<Array<Mesh | null>>([]);
  const hand = useHand();
  const setCursor = useCursor((s) => s.set);
  const detail = useApp((s) => s.budget.sphere);
  const tilt = raised ? -angle : 0;

  useRevoluteJoint(anchor as RefObject<RapierRigidBody>, bob as RefObject<RapierRigidBody>, [
    [0, 0, 0],
    [0, length, 0],
    [0, 0, 1],
  ]);

  useBeforePhysicsStep(() => {
    const body = bob.current;
    if (!body || hand.holding() === body) return;
    // Air and string friction: enough to park a ball that should be still, not enough to slow a swing.
    const v = body.linvel();
    const offset = body.translation().x - (anchor.current?.translation().x ?? 0);
    if (Math.abs(offset) < 0.06 && Math.hypot(v.x, v.y) < 0.4) {
      body.setLinvel({ x: v.x * 0.8, y: v.y * 0.8, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: body.angvel().z * 0.8 }, true);
    }
  });

  const scratch = useMemo(() => ({ a: new Vector3(), b: new Vector3(), dir: new Vector3(), up: new Vector3(0, 1, 0), q: new Quaternion() }), []);
  useFrame(() => {
    const top = anchor.current?.translation();
    if (!bob.current || !top) return;
    drawnPosition(bob.current, scratch.b);
    // Two strings in a V, as on the real thing. The V is what keeps the swing in one plane.
    strings.current.forEach((string, i) => {
      if (!string?.parent) return;
      scratch.a.set(top.x, top.y, top.z + (i ? 0.9 : -0.9));
      const span = scratch.a.distanceTo(scratch.b) - radius * 0.9;
      const dir = scratch.dir.copy(scratch.a).sub(scratch.b).normalize();
      string.position.copy(scratch.a).addScaledVector(dir, -span / 2);
      string.parent.worldToLocal(string.position);
      string.quaternion.copy(scratch.q.setFromUnitVectors(scratch.up, dir));
      string.scale.y = span;
    });
  });

  return (
    <>
      <RigidBody ref={anchor} type="fixed" colliders={false} position={[x, length, 0]} />
      <RigidBody
        ref={bob}
        colliders={false}
        ccd
        canSleep={false}
        linearDamping={0}
        angularDamping={0}
        position={[x + Math.sin(tilt) * length, length - Math.cos(tilt) * length, 0]}
        rotation={[0, 0, tilt]}
        userData={{ rest: floor }}
        onCollisionEnter={() => {
          const v = bob.current?.linvel();
          const p = bob.current?.translation();
          const speed = v ? Math.hypot(v.x, v.y) : 0;
          if (speed > 0.5 && p) {
            playImpact(speed / 9, mass * 3);
            onHit?.(new Vector3(p.x, p.y, p.z), speed);
          }
        }}
      >
        <BallCollider args={[radius]} mass={mass} restitution={restitution} friction={0} restitutionCombineRule={CoefficientCombineRule.Max} />
        <mesh
          castShadow
          receiveShadow
          onPointerDown={(e) => bob.current && hand.grab(e, bob.current, 'Pull back and let go')}
          onPointerOver={(e) => {
            e.stopPropagation();
            if (!hand.holding()) setCursor('grab', 'Pull back');
          }}
          onPointerOut={() => !hand.holding() && setCursor('look')}
        >
          <sphereGeometry args={[radius, ...detail]} />
          <meshPhysicalMaterial color={color} metalness={1} roughness={0.06} />
        </mesh>
      </RigidBody>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(m) => void (strings.current[i] = m)} raycast={() => null}>
          <cylinderGeometry args={[0.008, 0.008, 1, 6]} />
          <meshStandardMaterial color="#c9cdf0" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
    </>
  );
}

/** Newton's cradle, built from hinge constraints and contacts. Needs a 240 Hz world and a <Hand>. */
export function Cradle({
  position = [0, 0, 0],
  radius = 0.4,
  length = 2.4,
  count = 5,
  lifted = 1,
  angle = 0.75,
  restitution = 1,
  mass = 1,
  color = '#d6d9e6',
  rail,
  rest = false,
  onHit,
}: Props) {
  const pitch = radius * 2 + GAP;
  const half = ((count - 1) / 2) * pitch;
  return (
    <group position={position}>
      {Array.from({ length: count }, (_, i) => (
        <Pendulum key={i} x={i * pitch - half} raised={i < lifted} props={{ radius, length, angle, restitution, mass, color, onHit, floor: rest ? position[1] : undefined }} />
      ))}
      {[-0.9, 0.9].map((z) => (
        <mesh key={z} position={[0, length, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.035, 0.035, rail ?? half * 2 + 1.5, 16]} />
          <meshStandardMaterial color="#8b8ea3" metalness={1} roughness={0.25} />
        </mesh>
      ))}
    </group>
  );
}
