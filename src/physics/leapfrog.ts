import type { Vec3 } from './vec';

/**
 * Leapfrog bookkeeping for bodies in orbit.
 *
 * The engine applies a kick (acceleration × step) and then moves the body. Velocity therefore
 * belongs to the middle of a step and position to its ends. If the starting velocity is set
 * back by half a kick, that scheme is exactly the leapfrog method: second-order accurate and
 * stable over any number of laps. Half a kick forward gives the velocity that goes with the
 * current position, which is the one to show and to compute an orbit from.
 */
function kicked(position: Vec3, velocity: Vec3, mu: number, time: number): Vec3 {
  const r2 = position.x * position.x + position.y * position.y + position.z * position.z;
  if (r2 === 0) return { x: velocity.x, y: velocity.y, z: velocity.z };
  const k = (-mu * time) / (r2 * Math.sqrt(r2));
  return { x: velocity.x + position.x * k, y: velocity.y + position.y * k, z: velocity.z + position.z * k };
}

/** The velocity to hand to the engine so that the body starts with `velocity` at `position`. */
export const toEngine = (position: Vec3, velocity: Vec3, mu: number, step: number) => kicked(position, velocity, mu, -step / 2);

/** The true velocity at `position`, from the one the engine holds. */
export const fromEngine = (position: Vec3, velocity: Vec3, mu: number, step: number) => kicked(position, velocity, mu, step / 2);
