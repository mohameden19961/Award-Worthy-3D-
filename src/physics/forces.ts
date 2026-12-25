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

/** Something that attracts. `size` is the radius within which its pull is softened. */
export interface Attractor {
  position: Vec3;
  mass: number;
  size: number;
}

/**
 * Every body pulls on every other: a_i = Σ G m_j d / (d² + s²)^³⁄₂, added to `out`.
 *
 * Both bodies of a pair use the same softening, s² = size_i² + size_j². With a different one
 * for each, the two forces would not be equal and opposite and momentum would leak away.
 */
export function addMutualGravity(bodies: readonly Attractor[], G: number, out: Vec3[]): void {
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      const dx = b.position.x - a.position.x;
      const dy = b.position.y - a.position.y;
      const dz = b.position.z - a.position.z;
      const d2 = dx * dx + dy * dy + dz * dz + a.size * a.size + b.size * b.size;
      const k = G / (d2 * Math.sqrt(d2));
      const onA = k * b.mass;
      const onB = k * a.mass;
      out[i].x += dx * onA;
      out[i].y += dy * onA;
      out[i].z += dz * onA;
      out[j].x -= dx * onB;
      out[j].y -= dy * onB;
      out[j].z -= dz * onB;
    }
  }
}

/** Radius of a sphere of given mass at constant density. */
export const radiusForMass = (mass: number, density: number) => Math.cbrt((3 * mass) / (4 * Math.PI * density));
