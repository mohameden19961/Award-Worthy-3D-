import type { CameraControls } from '@react-three/drei';
import type { RefObject } from 'react';

type Controls = RefObject<CameraControls | null>;

/** Moves the camera closer (above 1) or further away, eased. */
export function zoomBy(controls: Controls, factor: number) {
  const c = controls.current;
  if (c) void c.dollyTo(c.distance / factor, true);
}

/** Holds the camera still while the hand drags a body. */
export const cameraLock = (controls: Controls) => ({
  onGrab: () => void (controls.current && (controls.current.enabled = false)),
  onRelease: () => void (controls.current && (controls.current.enabled = true)),
});
