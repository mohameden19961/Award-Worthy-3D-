import { useFrame } from '@react-three/fiber';
import { Physics, useBeforePhysicsStep, useRapier, type RapierRigidBody } from '@react-three/rapier';
import { use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { PhysicsClock } from '@/physics/clock';
import { preloadRapier } from '@/physics/rapier';
import { createPose, poseOf } from './poses';

/** Steps per simulated second. The same for every device: quality settings change the picture, never the physics. */
export const PHYSICS_HZ = 240;

interface Props {
  gravity?: [number, number, number];
  paused?: boolean;
  /** 1 is real time, 0.25 is quarter speed. */
  timeScale?: number;
  hz?: number;
  children: ReactNode;
}

/** Most time one frame may spend on physics, in milliseconds. */
const BUDGET_MS = 10;
/** A larger move than this in one step is a relaunch. It is shown at once instead of being swept through. */
const TELEPORT = 0.5;

/**
 * Drives Rapier with a fixed step and draws every body between its last two states, so motion
 * is smooth in slow motion and at any refresh rate while the simulation itself never changes.
 */
function Stepper({ paused, timeScale, hz }: { paused: boolean; timeScale: number; hz: number }) {
  const { step, world, rigidBodyStates } = useRapier();
  const clock = useMemo(() => new PhysicsClock(), []);
  const [failure, setFailure] = useState<unknown>(null);
  // Errors in the frame loop are invisible to React. Rethrown here, they reach the scene's
  // error screen, which can start the simulation again.
  if (failure) throw failure;

  const s = useMemo(() => ({ m: new Matrix4(), p: new Vector3(), q: new Quaternion(), scale: new Vector3() }), []);
  const last = useRef(false);

  const remember = () => {
    for (const { rigidBody } of rigidBodyStates.values()) {
      const body = rigidBody as RapierRigidBody;
      if (body.isFixed() || !world.getRigidBody(body.handle)) continue;
      const pose = poseOf(body) ?? createPose(body);
      const p = body.translation();
      const q = body.rotation();
      pose.before.set(p.x, p.y, p.z);
      pose.turnBefore.set(q.x, q.y, q.z, q.w);
    }
  };
  // Runs before every step, but only the state before the last one is needed.
  useBeforePhysicsStep(() => {
    if (last.current) remember();
  });

  const draw = (alpha: number) => {
    for (const state of rigidBodyStates.values()) {
      const body = state.rigidBody as RapierRigidBody;
      const pose = poseOf(body);
      if (!pose || !world.getRigidBody(body.handle)) continue;
      const p = body.translation();
      const q = body.rotation();
      s.p.set(p.x, p.y, p.z);
      s.q.set(q.x, q.y, q.z, q.w);
      const k = pose.before.distanceToSquared(s.p) > TELEPORT * TELEPORT ? 1 : alpha;
      pose.position.lerpVectors(pose.before, s.p, k);
      pose.rotation.slerpQuaternions(pose.turnBefore, s.q, k);
      s.m.compose(pose.position, pose.rotation, state.scale).premultiply(state.invertedWorldMatrix);
      if (state.meshType === 'instancedMesh') state.setMatrix(s.m);
      else s.m.decompose(state.object.position, state.object.quaternion, s.scale);
    }
  };

  const advance = (delta: number) => {
    if (paused) {
      step(0); // Copies positions set by hand to the meshes without advancing time.
      remember();
      draw(1);
      return;
    }
    const h = 1 / hz;
    const { steps, alpha } = clock.advance(delta, h, timeScale);
    const began = performance.now();
    for (let i = 0; i < steps; i++) {
      last.current = i === steps - 1 || performance.now() - began > BUDGET_MS;
      // One call per step: contacts are only reported after a call returns, so a bounce that
      // starts and ends inside a longer call would be lost. The nudge absorbs rounding error.
      step(h * (1 + 1e-7));
      if (last.current && i < steps - 1) {
        clock.drop();
        break;
      }
    }
    draw(alpha);
  };
  useFrame((_, delta) => {
    if (failure) return;
    try {
      advance(delta);
    } catch (error) {
      setFailure(error);
    }
  });
  return null;
}

function WakeOnGravityChange({ gravity }: { gravity: [number, number, number] }) {
  const { world } = useRapier();
  const [x, y, z] = gravity;
  useEffect(() => {
    world.forEachRigidBody((body) => body.wakeUp());
  }, [world, x, y, z]);
  return null;
}

export function PhysicsWorld({ gravity = [0, -9.81, 0], paused = false, timeScale = 1, hz = PHYSICS_HZ, children }: Props) {
  use(preloadRapier());
  return (
    <Physics gravity={gravity} paused timeStep={1 / hz} interpolate={false} colliders={false} numSolverIterations={6}>
      <Stepper paused={paused} timeScale={timeScale} hz={hz} />
      <WakeOnGravityChange gravity={gravity} />
      {children}
    </Physics>
  );
}
