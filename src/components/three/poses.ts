import type { RapierRigidBody } from '@react-three/rapier';
import { Quaternion, Vector3 } from 'three';

/** Where a body was before the last physics step, and where it is drawn in this frame. */
export interface Pose {
  before: Vector3;
  turnBefore: Quaternion;
  position: Vector3;
  rotation: Quaternion;
}

const poses = new WeakMap<RapierRigidBody, Pose>();

export const poseOf = (body: RapierRigidBody): Pose | undefined => poses.get(body);

export function createPose(body: RapierRigidBody): Pose {
  const pose = { before: new Vector3(), turnBefore: new Quaternion(), position: new Vector3(), rotation: new Quaternion() };
  poses.set(body, pose);
  return pose;
}

/**
 * The position a body is drawn at, between two physics steps. Anything attached to a body on
 * screen must use this and not `body.translation()`, or it would tremble against the body.
 */
export function drawnPosition(body: RapierRigidBody, out: Vector3): Vector3 {
  const pose = poses.get(body);
  if (pose) return out.copy(pose.position);
  const p = body.translation();
  return out.set(p.x, p.y, p.z);
}

/** The orientation a body is drawn with. See `drawnPosition`. */
export function drawnRotation(body: RapierRigidBody, out: Quaternion): Quaternion {
  const pose = poses.get(body);
  if (pose) return out.copy(pose.rotation);
  const q = body.rotation();
  return out.set(q.x, q.y, q.z, q.w);
}
