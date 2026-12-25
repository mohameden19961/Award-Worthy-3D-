import { InstancedRigidBodies, useBeforePhysicsStep, type InstancedRigidBodyProps, type RapierRigidBody } from '@react-three/rapier';
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Color, type InstancedMesh, type Vector3 } from 'three';
import { mulberry32 } from '@/lib/math';
import { gravityAcceleration } from '@/physics/forces';
import { circularSpeed } from '@/physics/kepler';
import { useApp } from '@/store/app';
import { add, cross, dot, length, normalize, scale, sub, vec } from '@/physics/vec';

/** The pointer, modelled as a point mass in the scene. */
export interface Probe {
  position: Vector3;
  /** Gravitational parameter. Zero while the pointer is away. */
  mu: number;
}

interface Props {
  count: number;
  /** Gravitational parameter of the central mass. */
  mu: number;
  probe: RefObject<Probe>;
  /** Shock waves waiting to be applied, drained on the next physics step. */
  shocks: RefObject<Vector3[]>;
  inner?: number;
  outer?: number;
}

const COLORS = ['#e9ebf5', '#e9ebf5', '#8b7cff', '#5f55c9', '#49d9ff', '#5d6174'];

/**
 * Rapier bodies in orbit around the origin. They feel inverse-square gravity from the
 * centre and from the pointer, and collide with each other and with the sphere.
 */
export function FloatingObjects({ count, mu, probe, shocks, inner = 3.4, outer = 6.6 }: Props) {
  const bodies = useRef<RapierRigidBody[]>(null);
  const mesh = useRef<InstancedMesh>(null);
  const detail = useApp((s) => s.budget.sphere);

  const { instances, colors } = useMemo(() => {
    const random = mulberry32(42);
    const list: InstancedRigidBodyProps[] = [];
    const tints: Color[] = [];
    for (let i = 0; i < count; i++) {
      // Orbits share a loose plane, tilted a little differently each.
      const tilt = vec((random() - 0.5) * 0.9 - 0.3, 1, (random() - 0.5) * 0.9 + 0.25);
      const axis = normalize(tilt);
      const side = normalize(cross(axis, vec(random() - 0.5, 0.1, random() - 0.5)));
      const r = inner + (outer - inner) * Math.sqrt(random());
      const position = scale(side, r);
      const velocity = scale(cross(axis, side), circularSpeed(mu, r) * (0.92 + random() * 0.16));
      const size = 0.07 + Math.pow(random(), 2.4) * 0.34;
      list.push({
        key: i,
        position: [position.x, position.y, position.z],
        linearVelocity: [velocity.x, velocity.y, velocity.z],
        angularVelocity: [random() * 2, random() * 2, random() * 2],
        scale: size,
      });
      tints.push(new Color(COLORS[Math.floor(random() * COLORS.length)]));
    }
    return { instances: list, colors: tints };
  }, [count, mu, inner, outer]);

  useLayoutEffect(() => {
    colors.forEach((c, i) => mesh.current?.setColorAt(i, c));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [colors]);

  useBeforePhysicsStep((world) => {
    const h = world.timestep;
    const pulses = shocks.current.splice(0);
    const { position: p, mu: pull } = probe.current;
    for (const body of bodies.current ?? []) {
      if (!body) continue;
      const r = body.translation();
      const v = body.linvel();
      const dist = length(r);
      let a = gravityAcceleration(r, vec(), mu, 0.4);
      if (pull > 0) a = add(a, gravityAcceleration(r, p, pull, 0.7));

      // Station keeping. Collisions bleed orbital energy, so a weak thruster steers each
      // body back toward a circular orbit inside the visible shell.
      const outward = scale(r, 1 / dist);
      const radial = dot(v, outward);
      const tangent = sub(v, scale(outward, radial));
      const speed = length(tangent);
      const wanted = circularSpeed(mu, dist);
      if (speed > 0.05) a = add(a, scale(tangent, (0.35 * (wanted - speed)) / speed));
      a = add(a, scale(outward, -0.35 * radial));
      if (dist > outer) a = add(a, scale(outward, -1.6 * (dist - outer)));
      if (dist < inner) a = add(a, scale(outward, 1.2 * (inner - dist)));

      for (const origin of pulses) {
        const away = sub(r, origin);
        const d = length(away);
        a = add(a, scale(away, (7 / h / (1 + d * d)) / Math.max(d, 0.3)));
      }
      const m = body.mass() * h;
      body.applyImpulse({ x: a.x * m, y: a.y * m, z: a.z * m }, true);
    }
  });

  return (
    <InstancedRigidBodies ref={bodies} instances={instances} colliders="ball" restitution={0.7} friction={0.2} angularDamping={0.2}>
      <instancedMesh ref={mesh} args={[undefined, undefined, count]} count={count} castShadow receiveShadow frustumCulled={false}>
        <sphereGeometry args={[1, ...detail]} />
        <meshPhysicalMaterial metalness={0.95} roughness={0.22} clearcoat={0.6} clearcoatRoughness={0.2} />
      </instancedMesh>
    </InstancedRigidBodies>
  );
}
