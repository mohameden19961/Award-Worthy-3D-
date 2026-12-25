import { length, scale, vec, type Vec3 } from './vec';

/** Drag coefficient of a smooth sphere at moderate Reynolds numbers. */
export const SPHERE_DRAG = 0.47;

/**
 * Newtonian attraction of a test point toward a mass, as an acceleration.
 * `softening` keeps the force finite when two bodies overlap (Plummer softening).
 */
export function gravityAcceleration(from: Vec3, to: Vec3, mu: number, softening = 0): Vec3 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const d2 = dx * dx + dy * dy + dz * dz + softening * softening;
  const k = mu / (d2 * Math.sqrt(d2));
  return vec(dx * k, dy * k, dz * k);
}

/** Quadratic air resistance: F = -½ ρ C_d A |v| v. */
export function dragForce(velocity: Vec3, radius: number, airDensity: number): Vec3 {
  const speed = length(velocity);
  if (airDensity === 0 || speed < 1e-6) return vec();
  const area = Math.PI * radius * radius;
  return scale(velocity, -0.5 * airDensity * SPHERE_DRAG * area * speed);
}

/** Speed at which drag balances weight. Infinite in a vacuum. */
export function terminalVelocity(mass: number, radius: number, gravity: number, airDensity: number) {
  if (airDensity === 0) return Infinity;
  return Math.sqrt((2 * mass * gravity) / (airDensity * SPHERE_DRAG * Math.PI * radius * radius));
}

/** Pairwise attraction for a small cluster. Returns one force per body, summing to zero. */
export function mutualGravity(bodies: ReadonlyArray<{ position: Vec3; mass: number }>, G: number, softening: number): Vec3[] {
  const forces = bodies.map(() => vec());
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = gravityAcceleration(bodies[i].position, bodies[j].position, G, softening);
      const k = bodies[i].mass * bodies[j].mass;
      forces[i].x += a.x * k;
      forces[i].y += a.y * k;
      forces[i].z += a.z * k;
      forces[j].x -= a.x * k;
      forces[j].y -= a.y * k;
      forces[j].z -= a.z * k;
    }
  }
  return forces;
}

/** Radius of a sphere of given mass at constant density. */
export const radiusForMass = (mass: number, density: number) => Math.cbrt((3 * mass) / (4 * Math.PI * density));
