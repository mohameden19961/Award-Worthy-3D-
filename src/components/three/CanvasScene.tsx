import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { SceneCursor } from '@/components/ui/Cursor';
import { ErrorBoundary, ReloadButton } from '@/components/ui/ErrorBoundary';
import { useInView } from '@/hooks/useInView';
import { usePageVisible } from '@/hooks/usePageVisible';
import { isMissingFile } from '@/lib/recover';
import { retryRapier } from '@/physics/rapier';
import { useApp } from '@/store/app';
import styles from './CanvasScene.module.css';
import type { SceneCamera } from './SceneCanvas';

/** Three.js arrives with the first scene, so a page's text never waits for it. */
const SceneCanvas = lazy(() => import('./SceneCanvas'));

interface Props {
  /** Describes the scene for people who cannot see it. */
  label: string;
  /** The scene itself. Load it lazily: it is only rendered once the canvas is near the viewport. */
  children: ReactNode;
  camera?: SceneCamera;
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

function Notice({ poster, title, body, action }: { poster?: string; title: string; body: string; action?: ReactNode }) {
  return (
    <div className={styles.notice} style={poster ? { backgroundImage: `url(${poster})` } : undefined} role="alert">
      <div>
        <p className={styles.noticeTitle}>{title}</p>
        <p>{body}</p>
        {action}
      </div>
    </div>
  );
}

/**
 * The frame around every 3D scene. It mounts the canvas when the scene approaches the
 * viewport, stops rendering off screen, and releases the WebGL context when far away,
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

  // GraphicsNotice explains once for the whole site; each scene just shows its picture.
  if (!webgl) {
    return (
      <div ref={host} className={`${styles.host} ${className}`} role="img" aria-label={`Still picture. ${label}`}>
        <div className={styles.still} style={poster ? { backgroundImage: `url(${poster})` } : undefined} />
      </div>
    );
  }

  return (
    <div ref={host} className={`${styles.host} ${className}`} data-painted={painted} data-cursor={cursor || undefined}>
      <ErrorBoundary
        fallback={(error, retry) => (
          <Notice
            poster={poster}
            title="The simulation stopped"
            body="Something in the 3D scene failed. The rest of the page still works."
            action={
              // A scene that never arrived cannot start over. Its files have to be fetched again.
              isMissingFile(error) ? (
                <ReloadButton />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    // Most scenes need the engine, so give it another chance too.
                    retryRapier().catch(() => undefined);
                    retry();
                  }}
                >
                  Try again
                </button>
              )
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
            <Suspense fallback={null}>
              <SceneCanvas
                label={label}
                className={styles.canvas}
                camera={camera}
                touch={touch}
                shadows={shadows}
                running={visible && pageVisible}
                onPaint={() => setPainted(true)}
                onLost={() => {
                  setPainted(false);
                  setLost(true);
                }}
                onPointerMissed={onPointerMissed}
              >
                {children}
              </SceneCanvas>
            </Suspense>
          )
        )}
      </ErrorBoundary>
      {mounted && !painted && !lost && (
        <div className={styles.loading} aria-hidden="true">
          <i />
          <p>Loading the scene</p>
        </div>
      )}
      {cursor && <SceneCursor area={host} />}
    </div>
  );
}
