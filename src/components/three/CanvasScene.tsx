import { Canvas, useFrame, useThree, type CanvasProps } from '@react-three/fiber';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { SceneCursor } from '@/components/ui/Cursor';
import { useInView } from '@/hooks/useInView';
import { usePageVisible } from '@/hooks/usePageVisible';
import { qualityLocked } from '@/lib/quality';
import { useApp } from '@/store/app';
import styles from './CanvasScene.module.css';

interface Props {
  /** Describes the scene for people who cannot see it. */
  label: string;
  children: ReactNode;
  camera?: CanvasProps['camera'];
  className?: string;
  /** 'page' keeps vertical swipes scrolling the page. 'scene' gives them to the canvas. */
  touch?: 'page' | 'scene';
  /** Show the contextual cursor over this scene. */
  cursor?: boolean;
  /** Still image for devices without WebGL. */
  poster?: string;
  shadows?: boolean;
  /** Keep the renderer alive when scrolled far away. */
  keepAlive?: boolean;
  onPointerMissed?: () => void;
}

/** Fades the canvas in after its first real frame, so shader compilation is never seen. */
function FirstFrame({ onFrame }: { onFrame: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 3) onFrame();
  });
  return null;
}

/** Steps the quality tier down if the device misses its frame budget for several seconds. */
function FrameGovernor() {
  const stepDown = useApp((s) => s.stepDown);
  const sample = useRef({ age: 0, time: 0, frames: 0, slow: 0 });
  useFrame((_, delta) => {
    if (qualityLocked) return;
    const s = sample.current;
    s.age += delta;
    if (s.age < 2.5 || delta > 0.4) return;
    s.time += delta;
    s.frames += 1;
    if (s.time < 1.5) return;
    s.slow = s.frames / s.time < 38 ? s.slow + 1 : 0;
    s.time = 0;
    s.frames = 0;
    if (s.slow >= 2) {
      s.slow = 0;
      s.age = 0;
      stepDown();
    }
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

function Notice({ poster, title, body, action }: { poster?: string; title: string; body: string; action?: ReactNode }) {
  return (
    <div className={styles.notice} style={poster ? { backgroundImage: `url(${poster})` } : undefined}>
      <div>
        <p className={styles.noticeTitle}>{title}</p>
        <p>{body}</p>
        {action}
      </div>
    </div>
  );
}

/**
 * The only place a <Canvas> is created. It mounts when the scene approaches the
 * viewport, stops rendering off screen, and releases its WebGL context when far away,
 * so a long page never holds more than two or three live contexts.
 */
export function CanvasScene({
  label,
  children,
  camera,
  className = '',
  touch = 'page',
  cursor = false,
  poster,
  shadows = true,
  keepAlive = false,
  onPointerMissed,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const near = useInView(host, '60% 0px');
  const far = !useInView(host, '180% 0px');
  const visible = useInView(host);
  const pageVisible = usePageVisible();
  const webgl = useApp((s) => s.webgl);
  const budget = useApp((s) => s.budget);
  const [mounted, setMounted] = useState(false);
  const [painted, setPainted] = useState(false);
  const [lost, setLost] = useState(false);

  useEffect(() => {
    if (near) setMounted(true);
    else if (far && !keepAlive) {
      setMounted(false);
      setPainted(false);
    }
  }, [near, far, keepAlive]);

  if (!webgl) {
    return (
      <div ref={host} className={`${styles.host} ${className}`} role="img" aria-label={label}>
        <Notice
          poster={poster}
          title="This scene needs WebGL 2"
          body="Your browser or graphics driver has it switched off. You are looking at a still frame. Turning on hardware acceleration, or opening the site in a current browser, brings the simulation to life."
        />
      </div>
    );
  }

  return (
    <div ref={host} className={`${styles.host} ${className}`} data-painted={painted} data-cursor={cursor || undefined}>
      <ErrorBoundary
        fallback={(_, retry) => (
          <Notice
            poster={poster}
            title="The simulation stopped"
            body="Something in the 3D scene failed to start. The rest of the page still works."
            action={
              <button type="button" onClick={retry}>
                Try again
              </button>
            }
          />
        )}
      >
        {lost ? (
          <Notice
            poster={poster}
            title="Graphics context lost"
            body="The browser reclaimed the GPU, usually after sleep or a driver update."
            action={
              <button type="button" onClick={() => setLost(false)}>
                Restart the scene
              </button>
            }
          />
        ) : (
          mounted && (
            <Canvas
              role="img"
              aria-label={label}
              className={styles.canvas}
              style={{ touchAction: touch === 'page' ? 'pan-y' : 'none' }}
              camera={camera}
              dpr={budget.dpr}
              shadows={shadows && budget.shadows ? 'percentage' : false}
              frameloop={visible && pageVisible ? 'always' : 'never'}
              gl={{ antialias: !budget.post, powerPreference: 'high-performance', alpha: false }}
              onPointerMissed={onPointerMissed}
            >
              <color attach="background" args={['#08090d']} />
              <Suspense fallback={null}>
                {children}
                <FirstFrame onFrame={() => setPainted(true)} />
              </Suspense>
              <FrameGovernor />
              <ContextGuard onLost={() => setLost(true)} />
            </Canvas>
          )
        )}
      </ErrorBoundary>
      {!painted && !lost && <div className={styles.loading} aria-hidden="true" />}
      {cursor && <SceneCursor area={host} />}
    </div>
  );
}
