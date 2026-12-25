import { useFrame } from '@react-three/fiber';
import { Physics, useRapier } from '@react-three/rapier';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '@/store/app';

interface Props {
  gravity?: [number, number, number];
  paused?: boolean;
  /** 1 is real time, 0.25 is quarter speed. */
  timeScale?: number;
  /** Fixed steps per simulated second. Defaults to the device budget. */
  hz?: number;
  children: ReactNode;
}

/**
 * Drives Rapier with a fixed step, so the same input always gives the same motion
 * whatever the display's refresh rate. Rounding (not flooring) the step count absorbs
 * timer noise that would otherwise show up as judder. A long frame is clamped, so a slow
 * device runs in slow motion instead of spiralling.
 */
function Stepper({ paused, timeScale, hz }: { paused: boolean; timeScale: number; hz: number }) {
  const { step } = useRapier();
  const debt = useRef(0);
  const [failure, setFailure] = useState<unknown>(null);
  // Errors in the frame loop are invisible to React. Rethrown here, they reach the scene's
  // error screen, which can start the simulation again.
  if (failure) throw failure;

  const advance = (delta: number) => {
    if (paused) {
      debt.current = 0;
      step(0); // Copies positions set by hand to the meshes without advancing time.
      return;
    }
    const h = 1 / hz;
    debt.current += Math.min(delta, 1 / 15) * timeScale;
    const count = Math.max(0, Math.round(debt.current / h));
    debt.current -= count * h;
    // One call per step: contacts are only reported after a call returns, so a bounce that
    // starts and ends inside a longer call would be lost. The nudge absorbs rounding error.
    for (let i = 0; i < count; i++) step(h * (1 + 1e-7));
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

export function PhysicsWorld({ gravity = [0, -9.81, 0], paused = false, timeScale = 1, hz, children }: Props) {
  const budgetHz = useApp((s) => s.budget.physicsHz);
  const rate = hz ?? budgetHz;
  return (
    <Physics gravity={gravity} paused timeStep={1 / rate} interpolate={false} colliders={false} numSolverIterations={6}>
      <Stepper paused={paused} timeScale={timeScale} hz={rate} />
      <WakeOnGravityChange gravity={gravity} />
      {children}
    </Physics>
  );
}
