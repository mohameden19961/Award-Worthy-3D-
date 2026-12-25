import { useEffect, useRef, type RefObject } from 'react';

/**
 * requestAnimationFrame while the element is on screen. The callback gets seconds since
 * the loop first ran and the last frame's duration. Writes should go straight to the DOM.
 */
export function useLoop(ref: RefObject<Element | null>, draw: (time: number, dt: number) => void, active = true) {
  const latest = useRef(draw);
  useEffect(() => {
    latest.current = draw;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!active) {
      latest.current(0, 0);
      return;
    }
    let frame = 0;
    let last = 0;
    let time = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      time += dt;
      latest.current(time, dt);
      frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      last = 0;
      if (entry.isIntersecting) frame = requestAnimationFrame(tick);
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [ref, active]);
}
