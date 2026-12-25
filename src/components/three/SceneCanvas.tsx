import { Canvas, useFrame, useThree, type CanvasProps } from '@react-three/fiber';
import { Suspense, useEffect, useRef, type ReactNode } from 'react';
import { measureFrame, sceneStarted, useApp } from '@/store/app';

export type SceneCamera = CanvasProps['camera'];

interface Props {
  label: string;
  children: ReactNode;
  className: string;
  camera?: SceneCamera;
  touch: 'page' | 'scene';
  shadows: boolean;
  running: boolean;
  /** The first complete picture is on screen. */
  onPaint: () => void;
  /** The browser took the graphics context away. */
  onLost: () => void;
  onPointerMissed?: () => void;
}

/** Reports the first real frames, so shader compilation is never seen, then keeps measuring. */
function Frames({ onPaint }: { onPaint: () => void }) {
  const frames = useRef(0);
  useEffect(sceneStarted, []);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 3) onPaint();
    measureFrame(Number(document.timeline.currentTime));
  });
  return null;
}

function ContextGuard({ onLost }: { onLost: () => void }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const el = gl.domElement;
    // R3F forces a context loss when it unmounts a canvas; only report real ones.
    const lost = (event: Event) => {
      event.preventDefault();
      if (el.isConnected) onLost();
    };
    el.addEventListener('webglcontextlost', lost);
    return () => el.removeEventListener('webglcontextlost', lost);
  }, [gl, onLost]);
  return null;
}

/** The only place a <Canvas> is created. Everything that needs Three.js is loaded behind it. */
export default function SceneCanvas({ label, children, className, camera, touch, shadows, running, onPaint, onLost, onPointerMissed }: Props) {
  const budget = useApp((s) => s.budget);
  return (
    <Canvas
      role="img"
      aria-label={label}
      className={className}
      style={{ touchAction: touch === 'page' ? 'pan-y' : 'none' }}
      camera={camera}
      dpr={budget.dpr}
      shadows={shadows ? 'percentage' : false}
      frameloop={running ? 'always' : 'never'}
      gl={{ antialias: !budget.post, powerPreference: 'high-performance', alpha: false }}
      onPointerMissed={onPointerMissed}
    >
      <color attach="background" args={['#08090d']} />
      <Suspense fallback={null}>
        {children}
        <Frames onPaint={onPaint} />
      </Suspense>
      <ContextGuard onLost={onLost} />
    </Canvas>
  );
}
