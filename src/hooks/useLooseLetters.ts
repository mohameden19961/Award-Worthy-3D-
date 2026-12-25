import gsap from 'gsap';
import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { LetterWorld } from '@/physics/letterWorld';
import { preloadRapier } from '@/physics/rapier';
import { lessMotion } from '@/hooks/useMediaQuery';

/**
 * Turns a heading's glyphs into rigid bodies on demand, and back into a heading.
 * Pixels per second squared; positive pulls up the page.
 */
export function useLooseLetters(stage: RefObject<HTMLElement | null>, gravity: number) {
  const world = useRef<LetterWorld | null>(null);
  const frame = useRef(0);
  const [loose, setLoose] = useState(false);

  const glyphs = useCallback(() => Array.from(stage.current?.querySelectorAll<HTMLElement>('[data-glyph]') ?? []), [stage]);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    world.current?.dispose();
    world.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const restore = useCallback(() => {
    stop();
    const reduced = lessMotion();
    gsap.to(glyphs(), { x: 0, y: 0, rotation: 0, duration: reduced ? 0 : 1.1, ease: 'back.out(1.3)', stagger: 0.012, clearProps: 'transform' });
    setLoose(false);
  }, [glyphs, stop]);

  const release = useCallback(
    async (x?: number, y?: number) => {
      if (!stage.current || world.current) return;
      const rapier = await preloadRapier();
      const host = stage.current;
      if (!host || world.current) return;
      gsap.killTweensOf(glyphs());
      gsap.set(glyphs(), { clearProps: 'transform' });
      const w = new LetterWorld(rapier, host, glyphs(), 64);
      world.current = w;
      w.setGravity(gravity);
      w.shatter(x ?? host.clientWidth / 2, y ?? host.clientHeight * 0.7);
      setLoose(true);
      let last = performance.now();
      const tick = (now: number) => {
        w.update(Math.min(0.05, (now - last) / 1000));
        last = now;
        frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [glyphs, gravity, stage],
  );

  // Tidy up after a visitor who has moved on, and when the layout changes under the bodies.
  useEffect(() => {
    const host = stage.current;
    if (!host || !loose) return;
    const leave = new IntersectionObserver(([entry]) => !entry.isIntersecting && restore());
    leave.observe(host);
    window.addEventListener('resize', restore);
    return () => {
      leave.disconnect();
      window.removeEventListener('resize', restore);
    };
  }, [loose, restore, stage]);

  const local = (event: PointerEvent) => {
    const box = stage.current!.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top] as const;
  };

  const handlers = {
    onPointerDown: async (event: PointerEvent<HTMLElement>) => {
      const glyph = (event.target as HTMLElement).closest<HTMLElement>('[data-glyph]');
      if (!glyph) return;
      const [x, y] = local(event);
      const { currentTarget, pointerId } = event;
      if (!world.current) await release(x, y);
      if (world.current?.grab(glyph, x, y) && currentTarget.isConnected) {
        try {
          currentTarget.setPointerCapture(pointerId);
        } catch {
          // The pointer was lifted while the physics engine was loading.
          world.current.drop();
        }
      }
    },
    onPointerMove: (event: PointerEvent) => world.current?.moveHand(...local(event)),
    onPointerUp: () => world.current?.drop(),
    onPointerCancel: () => world.current?.drop(),
  };

  return { loose, release, restore, handlers, setGravity: (g: number) => world.current?.setGravity(g) };
}
