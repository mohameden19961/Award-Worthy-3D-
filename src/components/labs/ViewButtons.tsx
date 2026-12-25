import { Minus, Plus, RotateCcwSquare, RotateCwSquare } from 'lucide-react';
import type { RefObject } from 'react';
import type { CameraHandle } from '@/components/three/camera';
import styles from './ViewButtons.module.css';

const TURN = Math.PI / 8;
const ZOOM = 1.25;

/** Everything dragging and pinching the background does, for people who cannot do either. */
export function ViewButtons({ scene }: { scene: RefObject<CameraHandle | null> }) {
  return (
    <div className={styles.row} role="group" aria-label="Camera">
      <span>Camera</span>
      <button type="button" aria-label="Turn left" title="Turn left" onClick={() => scene.current?.turn(-TURN)}>
        <RotateCwSquare size={18} />
      </button>
      <button type="button" aria-label="Turn right" title="Turn right" onClick={() => scene.current?.turn(TURN)}>
        <RotateCcwSquare size={18} />
      </button>
      <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => scene.current?.zoom(1 / ZOOM)}>
        <Minus size={18} />
      </button>
      <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => scene.current?.zoom(ZOOM)}>
        <Plus size={18} />
      </button>
    </div>
  );
}

const PUSHES: ReadonlyArray<[label: string, arrow: string, direction: [number, number, number]]> = [
  ['Push left', '←', [-1, 0, 0]],
  ['Push right', '→', [1, 0, 0]],
  ['Push up', '↑', [0, 1, 0]],
  ['Push toward you', '↓', [0, 0, 1]],
];

/** Sets the picked sphere moving without dragging it. */
export function PushButtons({ onPush }: { onPush: (direction: [number, number, number]) => void }) {
  return (
    <div className={styles.row} role="group" aria-label="Push the picked sphere">
      <span>Push it</span>
      {PUSHES.map(([label, arrow, direction]) => (
        <button key={label} type="button" aria-label={label} title={label} onClick={() => onPush(direction)}>
          <span aria-hidden="true">{arrow}</span>
        </button>
      ))}
    </div>
  );
}
