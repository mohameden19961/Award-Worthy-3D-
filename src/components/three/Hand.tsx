import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useBeforePhysicsStep, useRapier, type RapierRigidBody } from '@react-three/rapier';
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { BufferAttribute, BufferGeometry, Color, Line, LineBasicMaterial, Plane, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { useCursor } from '@/store/cursor';
import { drawnPosition, drawnRotation } from './poses';

/**
 * The visitor's hand, as a force.
 *
 * Dragging never teleports a body. The pointer is one end of a critically damped spring
 * and the grabbed point is the other. The spring's pull is capped, so heavy bodies lag,
 * light ones snap, and letting go keeps whatever velocity the pull had built up.
 */
interface HandApi {
  grab: (event: ThreeEvent<PointerEvent>, body: RapierRigidBody, label?: string) => void;
  holding: () => RapierRigidBody | null;
}

const HandContext = createContext<HandApi | null>(null);

export function useHand() {
  const hand = useContext(HandContext);
  if (!hand) throw new Error('useHand must be used inside <Hand>');
  return hand;
}

interface Props {
  children: ReactNode;
  /** Strongest pull, in newtons. */
  maxForce?: number;
  /** Fastest speed a body may keep on release. */
  maxThrow?: number;
  /** While paused a grabbed body is carried directly, since no time passes. */
  paused?: boolean;
  onGrab?: (body: RapierRigidBody) => void;
  onRelease?: (body: RapierRigidBody) => void;
}

const FREQUENCY = 14; // rad/s
const RELAXED = new Color('#49d9ff');
const STRAINED = new Color('#ffb27a');

export function Hand({ children, maxForce = 900, maxThrow = 26, paused = false, onGrab, onRelease }: Props) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  /** The scene's orbit camera, if it has one to hand a pinch over to. */
  const orbit = useThree((s) => s.controls);
  const { world } = useRapier();
  const callbacks = useRef({ onGrab, onRelease, paused });
  useEffect(() => {
    callbacks.current = { onGrab, onRelease, paused };
  });

  const state = useMemo(
    () => ({
      body: null as RapierRigidBody | null,
      pointerId: -1,
      /** Last pointer position on screen, in case a second finger turns the drag into a pinch. */
      client: new Vector2(),
      local: new Vector3(),
      target: new Vector3(),
      plane: new Plane(),
      ray: new Raycaster(),
      ndc: new Vector2(),
      strain: 0,
      // Scratch, reused every step.
      anchor: new Vector3(),
      arm: new Vector3(),
      velocity: new Vector3(),
      force: new Vector3(),
      rotation: new Quaternion(),
    }),
    [],
  );

  const tether = useMemo(() => {
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(6), 3));
    const line = new Line(geometry, new LineBasicMaterial({ transparent: true, depthTest: false }));
    line.frustumCulled = false;
    line.renderOrder = 10;
    line.visible = false;
    return line;
  }, []);
  useEffect(
    () => () => {
      tether.geometry.dispose();
      tether.material.dispose();
    },
    [tether],
  );

  const anchorOf = (body: RapierRigidBody) => {
    const p = body.translation();
    const q = body.rotation();
    state.rotation.set(q.x, q.y, q.z, q.w);
    state.arm.copy(state.local).applyQuaternion(state.rotation);
    return state.anchor.set(p.x, p.y, p.z).add(state.arm);
  };

  const api = useMemo<HandApi>(
    () => ({
      holding: () => state.body,
      grab: (event, body, label) => {
        if (state.body || event.button > 0) return;
        // A second finger means a pinch, never a second grab.
        if (event.nativeEvent.pointerType === 'touch' && !event.nativeEvent.isPrimary) return;
        event.stopPropagation();
        const p = body.translation();
        const q = body.rotation();
        state.body = body;
        state.pointerId = event.pointerId;
        state.client.set(event.nativeEvent.clientX, event.nativeEvent.clientY);
        state.rotation.set(q.x, q.y, q.z, q.w).invert();
        // Pull in slightly from the surface: it keeps the grip stable and still lets bodies swing.
        state.local.copy(event.point).sub(state.anchor.set(p.x, p.y, p.z)).multiplyScalar(0.6).applyQuaternion(state.rotation);
        state.target.copy(event.point);
        state.plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(state.force), event.point);
        body.wakeUp();
        useCursor.getState().set('drag', label);
        callbacks.current.onGrab?.(body);
      },
    }),
    [camera, state],
  );

  useEffect(() => {
    const el = gl.domElement;
    const move = (event: PointerEvent) => {
      if (!state.body || event.pointerId !== state.pointerId) return;
      state.client.set(event.clientX, event.clientY);
      const box = el.getBoundingClientRect();
      state.ndc.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
      state.ray.setFromCamera(state.ndc, camera);
      state.ray.ray.intersectPlane(state.plane, state.target);
      if (callbacks.current.paused) {
        const p = state.body.translation();
        const shift = state.force.copy(state.target).sub(anchorOf(state.body));
        state.body.setTranslation({ x: p.x + shift.x, y: p.y + shift.y, z: p.z + shift.z }, true);
      }
    };
    const letGo = () => {
      const { body } = state;
      if (!body) return;
      state.body = null;
      if (world.getRigidBody(body.handle)) {
        const v = body.linvel();
        const speed = Math.hypot(v.x, v.y, v.z);
        if (speed > maxThrow) {
          const k = maxThrow / speed;
          body.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true);
        }
      }
      useCursor.getState().set('look');
      callbacks.current.onRelease?.(body);
    };
    const release = (event: PointerEvent) => {
      if (event.pointerId === state.pointerId) letGo();
    };
    // Pinching with the first finger on a body: drop the body, then replay that finger for the
    // camera, which was switched off when it landed. Marked non-primary so nothing is grabbed.
    const yieldToPinch = (event: PointerEvent) => {
      if (!state.body || !orbit || event.pointerType !== 'touch' || event.isPrimary) return;
      const { pointerId, client } = state;
      letGo();
      el.dispatchEvent(new PointerEvent('pointerdown', { pointerId, clientX: client.x, clientY: client.y, pointerType: 'touch', isPrimary: false, buttons: 1, bubbles: true }));
    };
    // Pointer events fire before touch events, so by now we know if a body was hit.
    // Cancelling the touch here keeps the page still only while something is held.
    const claimTouch = (event: TouchEvent) => {
      if (state.body) event.preventDefault();
    };
    window.addEventListener('pointerdown', yieldToPinch, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    el.addEventListener('touchstart', claimTouch, { passive: false });
    return () => {
      window.removeEventListener('pointerdown', yieldToPinch, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      el.removeEventListener('touchstart', claimTouch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, maxThrow, orbit, state, world]);

  useBeforePhysicsStep((w) => {
    const { body } = state;
    if (!body) return;
    if (!w.getRigidBody(body.handle)) {
      state.body = null;
      return;
    }
    const h = w.timestep;
    const m = body.mass();
    const anchor = anchorOf(body);
    const v = body.linvel();
    const spin = body.angvel();
    // Velocity of the grabbed point: v + ω × r.
    state.velocity.set(
      v.x + spin.y * state.arm.z - spin.z * state.arm.y,
      v.y + spin.z * state.arm.x - spin.x * state.arm.z,
      v.z + spin.x * state.arm.y - spin.y * state.arm.x,
    );
    state.force
      .copy(state.target)
      .sub(anchor)
      .multiplyScalar(FREQUENCY * FREQUENCY)
      .addScaledVector(state.velocity, -2 * FREQUENCY)
      .multiplyScalar(m);
    const magnitude = state.force.length();
    if (magnitude > maxForce) state.force.multiplyScalar(maxForce / magnitude);
    state.strain = Math.min(1, magnitude / maxForce);
    body.applyImpulseAtPoint(state.force.multiplyScalar(h), anchor, true);
    const calm = Math.exp(-5 * h);
    body.setAngvel({ x: spin.x * calm, y: spin.y * calm, z: spin.z * calm }, true);
  });

  useFrame(() => {
    const { body } = state;
    tether.visible = Boolean(body);
    if (!body || !world.getRigidBody(body.handle)) return;
    const anchor = drawnPosition(body, state.anchor).add(state.arm.copy(state.local).applyQuaternion(drawnRotation(body, state.rotation)));
    const position = tether.geometry.attributes.position as BufferAttribute;
    position.setXYZ(0, anchor.x, anchor.y, anchor.z);
    position.setXYZ(1, state.target.x, state.target.y, state.target.z);
    position.needsUpdate = true;
    tether.material.color.lerpColors(RELAXED, STRAINED, state.strain);
  });

  return (
    <HandContext.Provider value={api}>
      {children}
      <primitive object={tether} />
    </HandContext.Provider>
  );
}
