import type { PlanetLook } from '@/components/three/Planet';
import { addMutualGravity, type Attractor } from './forces';
import { circularSpeed } from './kepler';
import type { Vec3 } from './vec';

/** The star's pull at the default setting (its mass times G, in star radii³ per second²). */
export const STAR_MU = 40;
export const STAR_RADIUS = 1;
/** Beyond this distance an escaping body is taken out of the simulation. */
export const EDGE = 58;
export const ESCAPE_RATIO = Math.SQRT2;

export interface PlanetSpec {
  id: string;
  name: string;
  note: string;
  color: string;
  radius: number;
  distance: number;
  /** Where on its orbit it starts, and how far the orbit leans, in radians. */
  angle: number;
  lean: number;
  /** Its own pull, as a share of the star's. Only used when planets attract each other. */
  share: number;
  look: PlanetLook;
}

/** An invented system. Distances are true to the simulation; planet sizes are enlarged so you can see them. */
export const PLANETS: PlanetSpec[] = [
  {
    id: 'cinder',
    name: 'Cinder',
    note: 'Close enough to glow. One lap takes a few seconds.',
    color: '#ff8a5c',
    radius: 0.24,
    distance: 3,
    angle: 0.6,
    lean: 0.05,
    share: 0.0002,
    look: { kind: 'lava', colors: ['#2a1b22', '#4a2a2c', '#ff6a2b'], seed: 3, spin: 0.2 },
  },
  {
    id: 'vesper',
    name: 'Vesper',
    note: 'The mild one, with oceans and weather.',
    color: '#6fb8ff',
    radius: 0.4,
    distance: 4.9,
    angle: 2.5,
    lean: 0.02,
    share: 0.001,
    look: { kind: 'terra', colors: ['#1d5fae', '#4b6b46', '#a48d68'], air: '#5aa8ff', seed: 2.2, tilt: 0.4, spin: 0.25 },
  },
  {
    id: 'rust',
    name: 'Rust',
    note: 'Small, cold and dry. The first to be thrown about by its big neighbour.',
    color: '#e59a72',
    radius: 0.3,
    distance: 7.2,
    angle: 4.6,
    lean: 0.07,
    share: 0.0004,
    look: { kind: 'rock', colors: ['#5b2f28', '#b0633f', '#e0a97e'], air: '#6b3a2c', seed: 5, tilt: 0.3, spin: 0.2 },
  },
  {
    id: 'goliath',
    name: 'Goliath',
    note: 'Holds more mass than the other four together.',
    color: '#e8cfa8',
    radius: 0.98,
    distance: 11.4,
    angle: 5.7,
    lean: 0.03,
    share: 0.022,
    look: { kind: 'gas', colors: ['#8a5a44', '#d8b48c', '#f1e2c8'], air: '#a77d5c', seed: 1, tilt: 0.1, spin: 0.3 },
  },
  {
    id: 'halo',
    name: 'Halo',
    note: 'An ice giant wearing the rubble of a moon.',
    color: '#b9b3ff',
    radius: 0.72,
    distance: 16.5,
    angle: 3.4,
    lean: 0.1,
    share: 0.006,
    look: {
      kind: 'ice',
      colors: ['#5a63c9', '#9fb4f0', '#e2ecff'],
      air: '#6a7cf0',
      seed: 7,
      tilt: 0.5,
      spin: 0.2,
      ring: { inner: 1.45, outer: 2.35, opacity: 0.85, colors: ['#6f6a96', '#d9d3ec'] },
    },
  },
];

export interface OrbitBody {
  id: string;
  name: string;
  color: string;
  radius: number;
  position: Vec3;
  velocity: Vec3;
  share: number;
  look?: PlanetLook;
}

/** Position and sideways velocity at a distance, for a given multiple of circular speed. */
export function launchState(distance: number, angle: number, lean: number, mu: number, ratio: number): { position: Vec3; velocity: Vec3 } {
  const v = circularSpeed(mu, distance) * ratio;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    position: { x: cos * distance, y: sin * distance * Math.sin(lean), z: -sin * distance * Math.cos(lean) },
    velocity: { x: -sin * v, y: cos * v * Math.sin(lean), z: -cos * v * Math.cos(lean) },
  };
}

export const buildSystem = (mu: number, ratio: number): OrbitBody[] =>
  PLANETS.map(({ id, name, color, radius, share, look, distance, angle, lean }) => ({ id, name, color, radius, share, look, ...launchState(distance, angle, lean, mu, ratio) }));

/**
 * Acceleration of every body, written into `out`: the star's inverse-square pull and, with
 * `mutual`, the pull of the bodies on each other. Masses are shares of the star's.
 */
export function orbitalAccelerations(bodies: readonly Attractor[], mu: number, mutual: boolean, out: Vec3[]): void {
  for (let i = 0; i < bodies.length; i++) {
    const { x, y, z } = bodies[i].position;
    const r2 = x * x + y * y + z * z;
    const k = r2 > 0 ? -mu / (r2 * Math.sqrt(r2)) : 0;
    out[i].x = x * k;
    out[i].y = y * k;
    out[i].z = z * k;
  }
  if (mutual) addMutualGravity(bodies, mu, out);
}

let probes = 0;
export const createProbe = (position: Vec3, velocity: Vec3): OrbitBody => {
  probes += 1;
  return { id: `probe-${probes}`, name: `Probe ${probes}`, color: '#ffb27a', radius: 0.13, share: 0, position, velocity };
};

/** Turns the velocity sideways to the star, in the same plane, and sets it to a multiple of circular speed. */
export function withSpeed(position: Vec3, velocity: Vec3, mu: number, ratio: number): Vec3 {
  const r = Math.hypot(position.x, position.y, position.z);
  const radial = (velocity.x * position.x + velocity.y * position.y + velocity.z * position.z) / (r * r);
  let t = { x: velocity.x - position.x * radial, y: velocity.y - position.y * radial, z: velocity.z - position.z * radial };
  let length = Math.hypot(t.x, t.y, t.z);
  if (length < 1e-6) {
    t = { x: position.z, y: 0, z: -position.x };
    length = Math.hypot(t.x, t.z) || 1;
  }
  const k = (circularSpeed(mu, r) * ratio) / length;
  return { x: t.x * k, y: t.y * k, z: t.z * k };
}

/** Whether the path, followed from here, ends in the star. A fast body can hit it on the way in. */
export const hitsStar = (bound: boolean, periapsis: number, inbound: boolean) => periapsis < STAR_RADIUS && (bound || inbound);

/** What to call the path a body is on. */
export function describeOrbit(e: number, bound: boolean, periapsis: number, inbound = false): string {
  if (hitsStar(bound, periapsis, inbound)) return 'Falling in';
  if (e === Infinity) return 'Straight line';
  if (!bound) return 'Escaping';
  if (e < 0.03) return 'Circle';
  return `Ellipse, e ${e.toFixed(2)}`;
}
