import type * as RapierModule from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { EnergyLedger, kineticEnergy, potentialEnergy } from '@/physics/energy';
import { gravityAcceleration } from '@/physics/forces';
import { circularSpeed, orbitFromState } from '@/physics/kepler';
import { preloadRapier } from '@/physics/rapier';

/** The real engine, headless, set up the way the labs set it up. */
let R: typeof RapierModule;
beforeAll(async () => {
  R = await preloadRapier();
});

const HZ = 240;
const makeWorld = (g: number) => {
  const world = new R.World({ x: 0, y: -g, z: 0 });
  world.timestep = 1 / HZ;
  world.numSolverIterations = 6;
  return world;
};
const ball = (world: RapierModule.World, y: number, { mass = 1, e = 0, radius = 0.5 } = {}) => {
  const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, y, 0).setCcdEnabled(true));
  world.createCollider(R.ColliderDesc.ball(radius).setMass(mass).setRestitution(e).setRestitutionCombineRule(R.CoefficientCombineRule.Max).setFriction(0), body);
  return body;
};
const floor = (world: RapierModule.World) => world.createCollider(R.ColliderDesc.cuboid(20, 1, 20).setTranslation(0, -1, 0).setRestitution(0));

describe('rigid bodies', () => {
  it('fall at g, whatever they weigh', () => {
    for (const mass of [0.5, 1, 20]) {
      const world = makeWorld(1.62);
      const body = ball(world, 100, { mass });
      for (let i = 0; i < 2 * HZ; i++) world.step();
      expect(body.linvel().y).toBeCloseTo(-3.24, 3); // The engine works in 32-bit floats.
      expect(100 - body.translation().y).toBeCloseTo(3.24, 1);
      world.free();
    }
  });

  it('bounce to e squared of the height', () => {
    const world = makeWorld(9.81);
    floor(world);
    const body = ball(world, 4.5, { e: 0.7 });
    let peak = 0;
    let bounced = false;
    for (let i = 0; i < 2.2 * HZ; i++) {
      const before = body.linvel().y;
      world.step();
      if (before < 0 && body.linvel().y > 0) bounced = true;
      if (bounced) peak = Math.max(peak, body.translation().y - 0.5);
      if (bounced && body.linvel().y < 0) break;
    }
    expect(peak / 4).toBeGreaterThan(0.45);
    expect(peak / 4).toBeLessThan(0.51);
    world.free();
  });

  it('give identical results every time', () => {
    const run = () => {
      const world = makeWorld(9.81);
      floor(world);
      const bodies = [2, 3.2, 4.4].map((y, i) => {
        const b = ball(world, y, { e: 0.6 });
        b.applyImpulse({ x: 0.3 * i, y: 0, z: 0.1 }, true);
        return b;
      });
      for (let i = 0; i < 4 * HZ; i++) world.step();
      const state = bodies.map((b) => Object.values(b.translation()));
      world.free();
      return state;
    };
    expect(run()).toEqual(run());
  });

  it('slide to a stop in v² / 2μg', () => {
    const world = makeWorld(9.81);
    world.createCollider(R.ColliderDesc.cuboid(50, 1, 20).setTranslation(0, -1, 0).setFriction(0.4));
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 0.25, 0));
    world.createCollider(R.ColliderDesc.cuboid(0.5, 0.25, 0.5).setFriction(0.4).setMass(2), body);
    body.setLinvel({ x: 4, y: 0, z: 0 }, true);
    for (let i = 0; i < 3 * HZ; i++) world.step();
    expect(body.translation().x).toBeGreaterThan(1.9);
    expect(body.translation().x).toBeLessThan(2.15);
    world.free();
  });
});

describe('Newton’s cradle', () => {
  const swing = (lifted: number) => {
    const world = makeWorld(9.81);
    const radius = 0.4;
    const bobs = Array.from({ length: 5 }, (_, i) => {
      const x = (i - 2) * (radius * 2 + 0.01);
      const angle = i < lifted ? -0.75 : 0;
      const anchor = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, 2.4, 0));
      const body = world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(x + Math.sin(angle) * 2.4, 2.4 - Math.cos(angle) * 2.4, 0)
          .setRotation({ x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) })
          .setCcdEnabled(true)
          .setCanSleep(false),
      );
      world.createCollider(R.ColliderDesc.ball(radius).setMass(1).setRestitution(1).setFriction(0), body);
      world.createImpulseJoint(R.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 2.4, z: 0 }, { x: 0, y: 0, z: 1 }), anchor, body, true);
      return { x, body };
    });
    const furthest = bobs.map(() => 0);
    for (let i = 0; i < 1.3 * HZ; i++) {
      world.step();
      bobs.forEach((b, n) => (furthest[n] = Math.max(furthest[n], b.body.translation().x - b.x)));
    }
    world.free();
    return furthest;
  };
  it('sends out as many as came in', () => {
    const one = swing(1);
    expect(one[4]).toBeGreaterThan(1.3);
    expect(one[3]).toBeLessThan(0.35);
    const two = swing(2);
    expect(Math.min(two[3], two[4])).toBeGreaterThan(1);
    expect(two[2]).toBeLessThan(0.45);
  });
});

describe('orbits in the engine', () => {
  it('close on themselves after one computed period', () => {
    const world = makeWorld(0);
    const body = ball(world, 0, { radius: 0.2 });
    const mu = 40;
    const start = { x: 5, y: 0, z: 0 };
    const velocity = { x: 0, y: 0, z: -circularSpeed(mu, 5) * 1.15 };
    body.setTranslation(start, true);
    body.setLinvel(velocity, true);
    const orbit = orbitFromState(start, velocity, mu);
    let far = 0;
    for (let i = 0; i < Math.round(orbit.period * HZ); i++) {
      const a = gravityAcceleration(body.translation(), { x: 0, y: 0, z: 0 }, mu);
      body.applyImpulse({ x: a.x / HZ, y: a.y / HZ, z: a.z / HZ }, true);
      world.step();
      const p = body.translation();
      far = Math.max(far, Math.hypot(p.x, p.z));
    }
    const p = body.translation();
    expect(Math.hypot(p.x - 5, p.z)).toBeLessThan(0.25);
    expect(far / orbit.apoapsis).toBeCloseTo(1, 2);
    world.free();
  });
});

describe('energy ledger', () => {
  it('reads no heat in free fall, and a quarter kept at e = 0.5', () => {
    const g = 9.81;
    const world = makeWorld(g);
    floor(world);
    const body = ball(world, 3.5, { mass: 2, e: 0.5 });
    const substep = 1 / HZ / 6;
    const mechanical = () => kineticEnergy(body) + potentialEnergy(body, g, 0.5, substep);
    const ledger = new EnergyLedger();
    const start = mechanical();
    let bounced = false;
    while (!bounced) {
      if (body.translation().y > 0.6) expect(ledger.heat).toBeLessThan(0.02);
      const falling = body.linvel().y < 0;
      ledger.open(mechanical());
      world.step();
      ledger.close(mechanical(), false);
      bounced = falling && body.linvel().y > 0;
    }
    expect(mechanical() / start).toBeCloseTo(0.25, 1);
    expect(mechanical() + ledger.heat).toBeCloseTo(start, 2);
    world.free();
  });
  it('does not call outside work heat', () => {
    const ledger = new EnergyLedger();
    ledger.open(10);
    ledger.close(4, true);
    expect(ledger.heat).toBe(0);
  });
});
