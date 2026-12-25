import { useEffect, useRef, type RefObject } from 'react';
import { useFinePointer } from '@/hooks/useMediaQuery';
import { useCursor } from '@/store/cursor';
import styles from './Cursor.module.css';

/**
 * Replaces the arrow inside a 3D scene, where "can I grab this?" is a real question.
 * Everywhere else the system cursor stays, because it already works.
 */
export function SceneCursor({ area }: { area: RefObject<HTMLElement | null> }) {
  const fine = useFinePointer();
  const mode = useCursor((s) => s.mode);
  const label = useCursor((s) => s.label);
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = area.current;
    if (!host || !fine) return;
    const setMode = useCursor.getState().set;
    const inScene = (target: EventTarget | null) => target instanceof HTMLCanvasElement && host.contains(target);
    const move = (event: PointerEvent) => {
      el.current?.style.setProperty('transform', `translate3d(${event.clientX}px, ${event.clientY}px, 0)`);
      const { mode: current } = useCursor.getState();
      if (current === 'drag') return;
      const inside = inScene(event.target);
      if (inside && current === 'hidden') setMode('look');
      if (!inside && current !== 'hidden') setMode('hidden');
    };
    const leave = () => useCursor.getState().mode !== 'drag' && setMode('hidden');
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      setMode('hidden');
    };
  }, [area, fine]);

  if (!fine) return null;
  return (
    <div ref={el} className={styles.cursor} data-mode={mode} aria-hidden="true">
      <span className={styles.ring} />
      <span className={styles.dot} />
      {label && <span className={styles.label}>{label}</span>}
    </div>
  );
}
