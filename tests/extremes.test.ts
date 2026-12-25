import type * as RapierModule from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { LONGEST_FRAME, PhysicsClock } from '@/physics/clock';
import { MASS_MAX, MASS_MIN, sphereRadius } from '@/physics/gravityStudies';
import { circularSpeed, orbitFromState, sampleOrbit } from '@/physics/kepler';
import { fromEngine, toEngine } from '@/physics/leapfrog';
import { createProbe, describeOrbit, orbitalAccelerations, PLANETS, STAR_MU } from '@/physics/orbitSystem';
import { preloadRapier } from '@/physics/rapier';
import { length, vec, type Vec3 } from '@/physics/vec';

let R: typeof RapierModule;
beforeAll(async () => {
  R = await preloadRapier();
});

const HZ = 240;
const STEP = 1 / HZ;
const makeWorld = (g: number) => {
  const world = new R.World({ x: 0, y: -g, z: 0 });
  world.timestep = STEP;
  world.numSolverIterations = 6;
  return world;
};

describe('physics clock', () => {
  /** Feeds a list of frame times and adds up the steps. */
  const steps = (frames: number[], rate = 1) => {
    const clock = new PhysicsClock();
    return frames.reduce((n, f) => n + clock.advance(f, STEP, rate).steps, 0);
  };
  it('runs the same number of steps at any refresh rate', () => {
    for (const fps of [30, 60, 75, 144, 240]) expect(steps(Array(fps * 2).fill(1 / fps))).toBe(2 * HZ);
  });
  it('is indifferent to uneven frames', () => {
    const uneven = Array.from({ length: 200 }, (_, i) => (i % 2 ? 0.004 : 0.016));
    expect(steps(uneven)).toBe(2 * HZ);
  });
  it('keeps moving the picture between steps in slow motion', () => {
    const clock = new PhysicsClock();
    const seen = Array.from({ length: 10 }, () => clock.advance(1 / 60, STEP, 0.05));
    expect(seen.map((t) => t.steps)).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    expect(new Set(seen.map((t) => t.alpha.toFixed(3))).size).toBe(5);
    for (const { alpha } of seen) expect(alpha).toBeGreaterThanOrEqual(0);
  });
  it('drops time after a long pause instead of chasing it', () => {
    expect(steps([12])).toBe(Math.round(LONGEST_FRAME * HZ));
  });
  it('ignores nonsense and stopped time', () => {
    expect(steps([0, -1, Number.NaN])).toBe(0);
    expect(steps([1, 1], 0)).toBe(0);
  });
});

describe('collisions at the limits of the controls', () => {
  /** The gravity lab's platform and one sphere, thrown straight down as fast as the hand allows. */
  const slam = (mass: number, g: number) => {
    const world = makeWorld(g);
    world.createCollider(R.ColliderDesc.cylinder(1, 7.4).setTranslation(0, -1, 0).setRestitution(0.6));
    const r = sphereRadius(mass);
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 6, 0).setLinvel(0, -22, 0).setCcdEnabled(true));
    world.createCollider(R.ColliderDesc.ball(r).setMass(mass).setRestitution(0.55), body);
    let lowest = Infinity;
    for (let i = 0; i < 6 * HZ; i++) {
      world.step();
      lowest = Math.min(lowest, body.translation().y - r);
    }
    const speed = length(body.linvel());
    world.free();
    return { lowest, speed, r };
  };
  it.each([
    [MASS_MIN, 30],
    [MASS_MAX, 30],
    [MASS_MIN, 0.5],
  ])('a %s kg sphere at %s m/s² never passes through the platform', (mass, g) => {
    const { lowest, speed, r } = slam(mass, g);
    // A contact is resolved in the step after it begins, so a sphere may dip by one step of travel.
    const impact = Math.sqrt(22 ** 2 + 2 * g * 6);
    expect(impact * STEP).toBeLessThan(r);
    expect(lowest).toBeGreaterThan(-impact * STEP);
    expect(Number.isFinite(speed)).toBe(true);
    expect(speed).toBeLessThan(40);
  });

  it('a stack with a mass ratio of 48 stays standing', () => {
    const world = makeWorld(9.81);
    world.createCollider(R.ColliderDesc.cuboid(5, 1, 5).setTranslation(0, -1, 0));
    const box = (y: number, mass: number) => {
      const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, y, 0));
      world.createCollider(R.ColliderDesc.cuboid(0.5, 0.5, 0.5).setMass(mass).setFriction(0.6), body);
      return body;
    };
    const [light, heavy] = [box(0.5, MASS_MIN), box(1.5, MASS_MAX)];
    for (let i = 0; i < 5 * HZ; i++) world.step();
    expect(light.translation().y).toBeCloseTo(0.5, 1);
    expect(heavy.translation().y).toBeCloseTo(1.5, 1);
    world.free();
  });
});

describe('the hand', () => {
  /** The spring that drags bodies, with its capped pull. */
  it.each([MASS_MIN, 5, MASS_MAX])('settles a %s kg body on the pointer without overshooting', (mass) => {
    const world = makeWorld(0);
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic());
    world.createCollider(R.ColliderDesc.ball(0.5).setMass(mass), body);
    const w = 14;
    let furthest = 0;
    for (let i = 0; i < 3 * HZ; i++) {
      let f = (w * w * (4 - body.translation().x) - 2 * w * body.linvel().x) * mass;
      f = Math.max(-1400, Math.min(1400, f));
      body.applyImpulse({ x: f * STEP, y: 0, z: 0 }, true);
      world.step();
      furthest = Math.max(furthest, body.translation().x);
    }
    expect(body.translation().x).toBeCloseTo(4, 2);
    expect(furthest).toBeLessThan(4.05);
    world.free();
  });
});

describe('orbits in the engine, with leapfrog bookkeeping', () => {
  /** Ten laps from apoapsis. Returns the worst energy error and how far the last lap ends from the start. */
  const tenLaps = (r0: number, ratio: number) => {
    const mu = STAR_MU;
    const world = makeWorld(0);
    const start = vec(r0);
    const v0 = vec(0, 0, -circularSpeed(mu, r0) * ratio);
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(r0, 0, 0).setCanSleep(false));
    world.createCollider(R.ColliderDesc.ball(0.2).setMass(1).setSensor(true), body);
    body.setLinvel(toEngine(start, v0, mu, STEP), true);
    const orbit = orbitFromState(start, v0, mu);
    const pull: Vec3[] = [vec()];
    let worst = 0;
    for (let i = 0; i < Math.round(10 * orbit.period * HZ); i++) {
      orbitalAccelerations([{ position: body.translation(), mass: 0, size: 0.2 }], mu, false, pull);
      body.applyImpulse({ x: pull[0].x * STEP, y: pull[0].y * STEP, z: pull[0].z * STEP }, true);
      world.step();
      const p = body.translation();
      const v = fromEngine(p, body.linvel(), mu, STEP);
      worst = Math.max(worst, Math.abs((length(v) ** 2 / 2 - mu / length(p)) / orbit.energy - 1));
    }
    const miss = length(vec(body.translation().x - r0, body.translation().y, body.translation().z)) / orbit.a;
    world.free();
    return { e: orbit.e, worst, miss };
  };
  it.each([
    [1, 1e-4, 0.01],
    [0.7, 1e-3, 0.01],
    [0.5, 5e-3, 0.02],
    [0.42, 0.02, 0.05],
  ])('at %s × circular speed keep their energy over ten laps', (ratio, energy, miss) => {
    const orbit = tenLaps(5, ratio);
    expect(orbit.worst).toBeLessThan(energy);
    expect(orbit.miss).toBeLessThan(miss);
  });
  it('undoes its own correction', () => {
    const p = vec(3, 0.2, -1);
    const v = vec(1, 2, 3);
    const back = fromEngine(p, toEngine(p, v, 40, STEP), 40, STEP);
    for (const axis of ['x', 'y', 'z'] as const) expect(back[axis]).toBeCloseTo(v[axis], 12);
    expect(toEngine(vec(), v, 40, STEP)).toEqual(v);
  });
});

describe('orbits without a conic section', () => {
  const points = (r: Vec3, v: Vec3, mu: number) => {
    const out = new Float32Array(50 * 3);
    sampleOrbit(orbitFromState(r, v, mu), 50, 58, out);
    return out;
  };
  it('move in a straight line when the star stops pulling', () => {
    const orbit = orbitFromState(vec(5, 0, 0), vec(0, 0, -3), 0);
    expect(orbit).toMatchObject({ bound: false, e: Infinity, periapsis: 5, period: Infinity });
    expect(describeOrbit(orbit.e, orbit.bound, orbit.periapsis, orbit.inbound)).toBe('Straight line');
    const line = points(vec(5, 0, 0), vec(0, 0, -3), 0);
    for (let i = 0; i < 50; i++) expect(line[i * 3]).toBeCloseTo(5, 5);
  });
  it('say so when a straight line ends in the star', () => {
    const at = orbitFromState(vec(5, 0, 0), vec(-3, 0, 0), 0);
    expect(describeOrbit(at.e, at.bound, at.periapsis, at.inbound)).toBe('Falling in');
    const away = orbitFromState(vec(5, 0, 0), vec(3, 0, 0), 0);
    expect(describeOrbit(away.e, away.bound, away.periapsis, away.inbound)).toBe('Straight line');
  });
  it('fall straight in when let go at rest', () => {
    const orbit = orbitFromState(vec(0, 0, 6), vec(), 40);
    expect(orbit).toMatchObject({ bound: true, e: 1, periapsis: 0 });
    expect(orbit.apoapsis).toBeCloseTo(6, 10);
    expect(describeOrbit(orbit.e, orbit.bound, orbit.periapsis, orbit.inbound)).toBe('Falling in');
    // Drawn from the star out to where the body is, and no further.
    const fall = points(vec(0, 0, 6), vec(), 40);
    expect(fall[2]).toBeCloseTo(0, 5);
    expect(fall[49 * 3 + 2]).toBeCloseTo(6, 5);
  });
  it('see a fast body heading for the star', () => {
    const orbit = orbitFromState(vec(9, 0, 0.2), vec(-12, 0, 0), 40);
    expect(orbit.bound).toBe(false);
    expect(describeOrbit(orbit.e, orbit.bound, orbit.periapsis, orbit.inbound)).toBe('Falling in');
    expect(describeOrbit(orbit.e, orbit.bound, orbit.periapsis, false)).toBe('Escaping');
  });
  it('never produce a broken number', () => {
    for (const mu of [0, 1e-9, 40, 100])
      for (const v of [vec(), vec(0, 0, 1e-9), vec(4), vec(-14), vec(0, 3, 9)])
        for (const n of points(vec(1.4, 0, 0), v, mu)) expect(Number.isFinite(n)).toBe(true);
  });
});

describe('planets that pull on each other', () => {
  it('push back as hard as they are pushed, even when they overlap', () => {
    for (const d of [0.05, 0.4, 1, 3]) {
      const [a, b] = [PLANETS[3], PLANETS[0]].map((p, i) => ({ position: vec(10 + i * d, 0, 2), mass: p.share, size: p.radius }));
      const alone: Vec3[] = [vec(), vec()];
      const both: Vec3[] = [vec(), vec()];
      orbitalAccelerations([a, b], STAR_MU, false, alone);
      orbitalAccelerations([a, b], STAR_MU, true, both);
      const onA = (both[0].x - alone[0].x) * a.mass;
      const onB = (both[1].x - alone[1].x) * b.mass;
      expect(onA).toBeGreaterThan(0);
      expect(onA + onB).toBeCloseTo(0, 12);
    }
  });
  it('are not disturbed by probes', () => {
    const planet = { position: vec(6), mass: PLANETS[1].share, size: PLANETS[1].radius };
    const probe = createProbe(vec(6.2), vec());
    const out: Vec3[] = [vec(), vec()];
    orbitalAccelerations([planet, { position: probe.position, mass: probe.share, size: probe.radius }], STAR_MU, true, out);
    expect(out[0].x).toBeCloseTo(-STAR_MU / 36, 10);
    expect(Math.abs(out[1].x + STAR_MU / 6.2 ** 2)).toBeGreaterThan(0.01);
  });
});
