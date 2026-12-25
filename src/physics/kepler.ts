import { cross, dot, length, normalize, scale, sub, vec, type Vec3 } from './vec';

export interface Orbit {
  /** Eccentricity: 0 circle, below 1 ellipse, 1 or more escape, infinite for a straight line. */
  e: number;
  /** Semi-major axis. Negative for an escape trajectory. */
  a: number;
  bound: boolean;
  /** Getting closer to the mass at this moment. */
  inbound: boolean;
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

/**
 * The two-body orbit implied by a position and velocity around a fixed mass at the origin.
 *
 * Two limits have no conic section and are handled on their own. Without gravity the path is a
 * straight line, reported with infinite eccentricity. Without sideways motion it is a straight
 * fall: an ellipse squeezed flat, with eccentricity 1 and a periapsis of 0, yet still bound.
 */
export function orbitFromState(r: Vec3, v: Vec3, mu: number): Orbit {
  const h = cross(r, v);
  const dist = length(r);
  const h2 = dot(h, h);
  if (!(mu > 0)) return straightLine(r, v);

  const energy = dot(v, v) / 2 - mu / dist;
  const eVec = sub(scale(cross(v, h), 1 / mu), scale(r, 1 / dist));
  const p = h2 / mu;
  const bound = energy < 0;
  const e = bound ? Math.min(length(eVec), 1) : length(eVec);
  const a = Math.abs(energy) < 1e-9 ? Infinity : -mu / (2 * energy);
  const toPeriapsis = e > 1e-5 ? normalize(eVec) : normalize(r);
  const ahead = h2 > 1e-12 ? normalize(cross(h, toPeriapsis)) : normalize(cross(vec(0, 1, 0), toPeriapsis));
  return {
    e,
    a,
    bound,
    inbound: dot(r, v) < 0,
    p,
    energy,
    periapsis: p / (1 + e),
    apoapsis: bound ? a * (1 + e) : Infinity,
    period: bound ? 2 * Math.PI * Math.sqrt((a * a * a) / mu) : Infinity,
    toPeriapsis,
    ahead,
  };
}

/** Newton's first law: with nothing pulling, the path is the tangent. */
function straightLine(r: Vec3, v: Vec3): Orbit {
  const speed = length(v);
  // A body at rest stays where it is: a path of one point.
  const ahead = speed > 1e-9 ? scale(v, 1 / speed) : vec();
  const closest = sub(r, scale(ahead, dot(r, ahead)));
  const periapsis = length(closest);
  return {
    e: Infinity,
    a: Infinity,
    bound: false,
    inbound: dot(r, v) < 0,
    p: Infinity,
    energy: (speed * speed) / 2,
    periapsis,
    apoapsis: Infinity,
    period: Infinity,
    toPeriapsis: periapsis > 1e-9 ? normalize(closest) : normalize(cross(vec(0, 1, 0), ahead)),
    ahead,
  };
}

/** Samples an orbit into `out` (xyz triplets). Escape paths are clipped at `maxRadius`. */
export function sampleOrbit(orbit: Orbit, count: number, maxRadius: number, out: Float32Array) {
  const { e, p, toPeriapsis, ahead, periapsis, apoapsis } = orbit;
  const put = (i: number, x: number, y: number) => {
    out[i * 3] = toPeriapsis.x * x + ahead.x * y;
    out[i * 3 + 1] = toPeriapsis.y * x + ahead.y * y;
    out[i * 3 + 2] = toPeriapsis.z * x + ahead.z * y;
  };

  if (e === Infinity) {
    const half = Math.sqrt(Math.max(0, maxRadius * maxRadius - periapsis * periapsis));
    for (let i = 0; i < count; i++) put(i, periapsis, half * ((2 * i) / (count - 1) - 1));
    return;
  }
  if (p < 1e-9) {
    const top = Math.min(apoapsis, maxRadius);
    for (let i = 0; i < count; i++) put(i, (-top * i) / (count - 1), 0);
    return;
  }

  let limit = Math.PI;
  if (!orbit.bound || apoapsis > maxRadius) {
    const cos = Math.min(1, Math.max(-1, (p / maxRadius - 1) / Math.max(e, 1e-6)));
    limit = Math.acos(cos);
  }
  for (let i = 0; i < count; i++) {
    const nu = -limit + (2 * limit * i) / (count - 1);
    const r = p / (1 + e * Math.cos(nu));
    put(i, r * Math.cos(nu), r * Math.sin(nu));
  }
}

/**
 * Whether two orbits would draw the same line, to about a ten-thousandth of its size. The direction of
 * periapsis alone does not count: on a circle it is arbitrary.
 */
export function samePath(a: Orbit, b: Orbit) {
  const straight = a.e === Infinity;
  if (straight !== (b.e === Infinity) || a.bound !== b.bound) return false;
  const near = (x: number, y: number) => Math.abs(x - y) <= 1e-4 * Math.max(1, Math.abs(x));
  if (!straight && !near(a.p, b.p)) return false;
  if (a.bound && !near(a.apoapsis, b.apoapsis)) return false;
  const reach = (o: Orbit) => scale(o.toPeriapsis, straight ? o.periapsis : o.e);
  const facing = (o: Orbit) => (straight ? o.ahead : cross(o.toPeriapsis, o.ahead));
  const [ra, rb, fa, fb] = [reach(a), reach(b), facing(a), facing(b)];
  return (['x', 'y', 'z'] as const).every((k) => near(ra[k], rb[k]) && near(fa[k], fb[k]));
}

/** Solves Kepler's equation M = E - e sin E and returns the true anomaly. */
export function trueAnomaly(meanAnomaly: number, e: number) {
  const M = meanAnomaly - 2 * Math.PI * Math.round(meanAnomaly / (2 * Math.PI));
  // On long thin orbits Newton's method only settles if it starts from the far end, on the same side.
  let E = e < 0.8 ? M : Math.sign(M) * Math.PI;
  for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
}
