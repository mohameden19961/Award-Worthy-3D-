import type { CameraControls } from '@react-three/drei';
import type { RefObject } from 'react';
import { lessMotion } from '@/hooks/useMediaQuery';

type Controls = RefObject<CameraControls | null>;

/** What every scene with a movable camera offers to buttons and keys. */
export interface CameraHandle {
  /** Above 1 is closer. */
  zoom: (factor: number) => void;
  /** Walks around the scene, in radians. Positive is to the right. */
  turn: (angle: number) => void;
}

/** Moves glide, unless the visitor asked for less motion. */
const smooth = () => !lessMotion();

/** Moves the camera closer (above 1) or further away. */
export function zoomBy(controls: Controls, factor: number) {
  const c = controls.current;
  if (c) void c.dollyTo(c.distance / factor, smooth());
}

export function turnBy(controls: Controls, angle: number) {
  void controls.current?.rotate(angle, 0, smooth());
}

/** Holds the camera still while the hand drags a body. */
export const cameraLock = (controls: Controls) => ({
  onGrab: () => void (controls.current && (controls.current.enabled = false)),
  onRelease: () => void (controls.current && (controls.current.enabled = true)),
});
