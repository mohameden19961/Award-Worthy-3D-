import { add, cross, dot, length, normalize, scale, sub, vec, type Vec3 } from './vec';

export interface Orbit {
  /** Eccentricity: 0 circle, below 1 ellipse, 1 or more escape. */
  e: number;
  /** Semi-major axis. Negative for an escape trajectory. */
  a: number;
  bound: boolean;
  periapsis: number;
  apoapsis: number;
  period: number;
  /** Specific orbital energy. Negative means bound. */
  energy: number;
  /** Semi-latus rectum. */
  p: number;
  /** Unit vectors in the orbital plane: toward periapsis, and 90 degrees ahead. */
  toPeriapsis: Vec3;
  ahead: Vec3;
}

export const circularSpeed = (mu: number, r: number) => Math.sqrt(mu / r);
export const escapeSpeed = (mu: number, r: number) => Math.sqrt((2 * mu) / r);

/** The two-body orbit implied by a position and velocity around a fixed mass at the origin. */
export function orbitFromState(r: Vec3, v: Vec3, mu: number): Orbit {
  const h = cross(r, v);
  const dist = length(r);
  const energy = dot(v, v) / 2 - mu / dist;
  const eVec = sub(scale(cross(v, h), 1 / mu), scale(r, 1 / dist));
  const e = length(eVec);
  const h2 = dot(h, h);
  const p = h2 / mu;
  const bound = energy < 0 && e < 1;
  const a = Math.abs(energy) < 1e-9 ? Infinity : -mu / (2 * energy);
  const toPeriapsis = e > 1e-5 ? normalize(eVec) : normalize(r);
  const ahead = h2 > 1e-12 ? normalize(cross(h, toPeriapsis)) : normalize(cross(vec(0, 1, 0), toPeriapsis));
  return {
    e,
    a,
    bound,
    p,
    energy,
    periapsis: p / (1 + e),
    apoapsis: bound ? p / (1 - e) : Infinity,
    period: bound ? 2 * Math.PI * Math.sqrt((a * a * a) / mu) : Infinity,
    toPeriapsis,
    ahead,
  };
}

/** Samples an orbit into `out` (xyz triplets). Escape paths are clipped at `maxRadius`. */
export function sampleOrbit(orbit: Orbit, count: number, maxRadius: number, out: Float32Array) {
  const { e, p, toPeriapsis, ahead } = orbit;
  let limit = Math.PI;
  if (!orbit.bound || orbit.apoapsis > maxRadius) {
    const cos = Math.min(1, Math.max(-1, (p / maxRadius - 1) / Math.max(e, 1e-6)));
    limit = Math.acos(cos);
  }
  for (let i = 0; i < count; i++) {
    const nu = -limit + (2 * limit * i) / (count - 1);
    const r = p / (1 + e * Math.cos(nu));
    const point = add(scale(toPeriapsis, r * Math.cos(nu)), scale(ahead, r * Math.sin(nu)));
    out[i * 3] = point.x;
    out[i * 3 + 1] = point.y;
    out[i * 3 + 2] = point.z;
  }
}

/** Solves Kepler's equation M = E - e sin E and returns the true anomaly. */
export function trueAnomaly(meanAnomaly: number, e: number) {
  const M = meanAnomaly - 2 * Math.PI * Math.round(meanAnomaly / (2 * Math.PI));
  // On long thin orbits Newton's method only settles if it starts from the far end, on the same side.
  let E = e < 0.8 ? M : Math.sign(M) * Math.PI;
  for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
}
