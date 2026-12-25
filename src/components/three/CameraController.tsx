import { CameraControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import CameraControlsImpl from 'camera-controls';
import { useEffect, type RefObject } from 'react';

const { ACTION } = CameraControlsImpl;

interface Props {
  controls: RefObject<CameraControls | null>;
  minDistance: number;
  maxDistance: number;
  minPolarAngle?: number;
  maxPolarAngle?: number;
  /**
   * 'page': the wheel scrolls the page and Ctrl + wheel (what a trackpad pinch sends) zooms.
   * 'zoom': the wheel always zooms.
   */
  wheel?: 'page' | 'zoom';
}

/** Orbit camera shared by every explorable scene: drag to look, pinch to zoom, eased moves. */
export function CameraController({ controls, minDistance, maxDistance, minPolarAngle = 0.12, maxPolarAngle = Math.PI - 0.12, wheel = 'page' }: Props) {
  const canvas = useThree((s) => s.gl.domElement);

  useEffect(() => {
    if (wheel !== 'page') return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const c = controls.current;
      if (c) void c.dollyTo(c.distance * Math.exp(event.deltaY * 0.006), true);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [canvas, controls, wheel]);

  return (
    <CameraControls
      ref={controls}
      makeDefault
      minDistance={minDistance}
      maxDistance={maxDistance}
      minPolarAngle={minPolarAngle}
      maxPolarAngle={maxPolarAngle}
      smoothTime={0.45}
      draggingSmoothTime={0.12}
      mouseButtons={{ left: ACTION.ROTATE, middle: ACTION.NONE, right: ACTION.NONE, wheel: wheel === 'zoom' ? ACTION.DOLLY : ACTION.NONE }}
      touches={{ one: ACTION.TOUCH_ROTATE, two: ACTION.TOUCH_DOLLY_ROTATE, three: ACTION.NONE }}
    />
  );
}
