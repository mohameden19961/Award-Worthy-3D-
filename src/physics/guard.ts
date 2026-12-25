import type { Vec3 } from './vec';

/**
 * Safety net for the simulations. A rigid-body engine has no answer to NaN: one bad number
 * reaches every body it touches. These checks sit where numbers enter and leave the engine.
 */

/** Fastest the keyboard or the hand may make a body go, in metres per second. */
export const MAX_THROW = 22;

export const isFiniteVec = (v: Vec3) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

/** The same direction, no faster than `max`. A direction that is not a number becomes rest. */
export function limitSpeed(v: Vec3, max: number): Vec3 {
  if (!isFiniteVec(v)) return { x: 0, y: 0, z: 0 };
  const speed = Math.hypot(v.x, v.y, v.z);
  if (speed <= max) return { x: v.x, y: v.y, z: v.z };
  const k = max / speed;
  return { x: v.x * k, y: v.y * k, z: v.z * k };
}

/** An upright cylinder around the origin. Bodies are free anywhere inside it. */
export interface Arena {
  radius: number;
  floor: number;
  ceiling: number;
}

/** True when a body has left the arena, or when its position or velocity is no longer a number. */
export function hasStrayed(position: Vec3, velocity: Vec3, arena: Arena): boolean {
  if (!isFiniteVec(position) || !isFiniteVec(velocity)) return true;
  return position.y < arena.floor || position.y > arena.ceiling || Math.hypot(position.x, position.z) > arena.radius;
}
