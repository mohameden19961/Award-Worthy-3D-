import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';

/**
 * A DOM label pinned to a point in the scene. Html re-mounts when its target element
 * changes, which happens once as the canvas connects its events, and a label can be lost
 * in the swap. Naming the target up front avoids it.
 */
export function Tag({ position, children }: { position: [number, number, number]; children: ReactNode }) {
  const host = useThree((s) => s.gl.domElement.parentElement);
  const portal = useRef(host as HTMLElement);
  return (
    <Html position={position} center portal={portal} zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
      {children}
    </Html>
  );
}
