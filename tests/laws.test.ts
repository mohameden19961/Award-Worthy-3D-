import { describe, expect, it } from 'vitest';
import { bounceHeights, collide1D } from '@/physics/collisions';
import { addMutualGravity, dragForce, gravityAcceleration, radiusForMass, terminalVelocity } from '@/physics/forces';
import { circularSpeed, escapeSpeed, orbitFromState, samePath, sampleOrbit, trueAnomaly } from '@/physics/kepler';
import { buildSystem, describeOrbit, launchState, STAR_MU, withSpeed } from '@/physics/orbitSystem';
import { length, vec } from '@/physics/vec';

describe('forces', () => {
  it('falls with the square of distance', () => {
    const near = length(gravityAcceleration(vec(1), vec(), 10));
    const far = length(gravityAcceleration(vec(3), vec(), 10));
    expect(near / far).toBeCloseTo(9, 10);
  });
  it('points at the attracting mass and stays finite when bodies overlap', () => {
    const a = gravityAcceleration(vec(2, 0, 0), vec(), 5);
    expect(a.x).toBeLessThan(0);
    expect(length(gravityAcceleration(vec(), vec(), 5, 0.6))).toBe(0);
  });
  it('obeys the third law: internal forces cancel', () => {
    // Different sizes on purpose: the softening of a pair must not depend on which side you ask.
    const bodies = [{ position: vec(0, 1, 2), mass: 3, size: 0.2 }, { position: vec(0.4, 1, 2), mass: 9, size: 1 }, { position: vec(-2, 5, 1), mass: 0.5, size: 0.4 }];
    const pull = bodies.map(() => vec());
    addMutualGravity(bodies, 6, pull);
    expect(length(pull[0])).toBeGreaterThan(1);
    for (const axis of ['x', 'y', 'z'] as const) expect(pull.reduce((s, a, i) => s + a[axis] * bodies[i].mass, 0)).toBeCloseTo(0, 12);
  });
  it('has drag equal to weight at terminal velocity', () => {
    const r = radiusForMass(5, 5.1);
    const v = terminalVelocity(5, r, 9.81, 1.225);
    expect(dragForce(vec(0, -v, 0), r, 1.225).y).toBeCloseTo(5 * 9.81, 8);
    expect(terminalVelocity(5, r, 1.62, 0)).toBe(Infinity);
  });
});

describe('collisions', () => {
  it('conserves momentum at any restitution', () => {
    for (const e of [0, 0.3, 0.8, 1]) {
      const r = collide1D({ m1: 3, m2: 7, v1: 5, v2: -2, e });
      expect(3 * r.v1 + 7 * r.v2).toBeCloseTo(1, 10);
      expect(r.v2 - r.v1).toBeCloseTo(e * 7, 10);
    }
  });
  it('loses energy only when restitution is below one', () => {
    expect(collide1D({ m1: 1, m2: 4, v1: 6, v2: 0, e: 1 }).lost).toBeCloseTo(0, 10);
    expect(collide1D({ m1: 1, m2: 1, v1: 6, v2: 0, e: 0 }).lost).toBeCloseTo(9, 10);
  });
  it('swaps velocities between equal masses', () => {
    const r = collide1D({ m1: 2, m2: 2, v1: 4, v2: 0, e: 1 });
    expect([r.v1, r.v2]).toEqual([0, 4]);
  });
  it('keeps e squared of the height at each bounce', () => {
    expect(bounceHeights(2, 0.5, 3)).toEqual([2, 0.5, 0.125]);
  });
});

describe('orbits', () => {
  it('needs root two times circular speed to escape', () => {
    expect(escapeSpeed(STAR_MU, 7) / circularSpeed(STAR_MU, 7)).toBeCloseTo(Math.SQRT2, 12);
    expect(orbitFromState(vec(7), vec(0, 0, circularSpeed(STAR_MU, 7) * 1.42), STAR_MU).bound).toBe(false);
    expect(orbitFromState(vec(7), vec(0, 0, circularSpeed(STAR_MU, 7) * 1.41), STAR_MU).bound).toBe(true);
  });
  it('recovers the shape of a known ellipse', () => {
    const o = orbitFromState(vec(4), vec(0, 0, circularSpeed(STAR_MU, 4) * Math.sqrt(1.5)), STAR_MU);
    expect(o.e).toBeCloseTo(0.5, 10);
    expect(o.periapsis).toBeCloseTo(4, 10);
    expect(o.apoapsis).toBeCloseTo(12, 9);
  });
  it('follows Kepler’s third law', () => {
    const period = (r: number) => orbitFromState(vec(r), vec(0, 0, circularSpeed(STAR_MU, r)), STAR_MU).period;
    expect((period(8) / period(2)) ** 2).toBeCloseTo((8 / 2) ** 3, 8);
  });
  it('inverts Kepler’s equation, even for long thin orbits', () => {
    for (const e of [0, 0.3, 0.79, 0.8, 0.95])
      for (const M of [-3.1, -3, -1, -0.02, 0, 0.01, 0.5, 2, 3.1]) {
        const nu = trueAnomaly(M, e);
        const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
        expect(E - e * Math.sin(E)).toBeCloseTo(M, 6);
      }
  });
  it('draws a path through the point it was launched from', () => {
    const { position, velocity } = launchState(6, 1.1, 0.2, STAR_MU, 1.2);
    const out = new Float32Array(3 * 720);
    sampleOrbit(orbitFromState(position, velocity, STAR_MU), 720, 60, out);
    let nearest = Infinity;
    for (let i = 0; i < 720; i++) nearest = Math.min(nearest, Math.hypot(out[i * 3] - position.x, out[i * 3 + 1] - position.y, out[i * 3 + 2] - position.z));
    expect(nearest).toBeLessThan(0.06);
  });
  it('knows when a path has to be drawn again', () => {
    const at = (angle: number, ratio: number) => {
      const { position, velocity } = launchState(6, angle, 0.2, STAR_MU, ratio);
      return orbitFromState(position, velocity, STAR_MU);
    };
    // The same circle seen from two places on it, although its periapsis points elsewhere.
    expect(samePath(at(0.3, 1), at(0.3, 1))).toBe(true);
    const flat = (angle: number) => {
      const speed = circularSpeed(STAR_MU, 5);
      return orbitFromState(vec(5 * Math.cos(angle), 0, 5 * Math.sin(angle)), vec(-speed * Math.sin(angle), 0, speed * Math.cos(angle)), STAR_MU);
    };
    expect(samePath(flat(0), flat(2))).toBe(true);
    expect(samePath(at(0.3, 1.2), at(0.3, 1.201))).toBe(false);
    expect(samePath(at(0.3, 1.2), at(0.4, 1.2))).toBe(false);
    expect(samePath(at(0.3, 1.2), at(0.3, 1.5))).toBe(false);
    // Reversed, tilted, and without gravity.
    const p = vec(5);
    expect(samePath(orbitFromState(p, vec(0, 0, 3), STAR_MU), orbitFromState(p, vec(0, 0, -3), STAR_MU))).toBe(false);
    expect(samePath(orbitFromState(p, vec(0, 0, 3), STAR_MU), orbitFromState(p, vec(0, 0.1, 3), STAR_MU))).toBe(false);
    expect(samePath(orbitFromState(p, vec(0, 0, 3), 0), orbitFromState(vec(5, 0, 1), vec(0, 0, 3), 0))).toBe(true);
    expect(samePath(orbitFromState(p, vec(0, 0, 3), 0), orbitFromState(p, vec(0, 0, 3), STAR_MU))).toBe(false);
  });
  it('launches every planet onto a circle at ratio one', () => {
    for (const b of buildSystem(STAR_MU, 1)) expect(orbitFromState(b.position, b.velocity, STAR_MU).e).toBeLessThan(1e-9);
  });
  it('sets speed as a multiple of circular speed, square to the star', () => {
    const p = vec(3, 1, -4);
    const v = withSpeed(p, vec(1, 2, 3), STAR_MU, 1.3);
    expect(length(v)).toBeCloseTo(1.3 * circularSpeed(STAR_MU, length(p)), 10);
    expect(v.x * p.x + v.y * p.y + v.z * p.z).toBeCloseTo(0, 10);
  });
  it('names what it sees', () => {
    expect(describeOrbit(0, true, 5)).toBe('Circle');
    expect(describeOrbit(0.4, true, 5)).toBe('Ellipse, e 0.40');
    expect(describeOrbit(0.9, true, 0.4)).toBe('Falling in');
    expect(describeOrbit(1.2, false, 5)).toBe('Escaping');
  });
});
