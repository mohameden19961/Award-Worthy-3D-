import gsap from 'gsap';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { MassType, ramp } from '@/components/ui/MassType';
import { LetterWorld } from '@/physics/letterWorld';
import { preloadRapier } from '@/physics/rapier';
import styles from './FinalCta.module.css';

const G = 14;
const profile = ramp(0.55, -0.55);

/** The closing headline is made of rigid bodies. Touch it and it stops obeying. */
export function FinalCta() {
  const stage = useRef<HTMLElement>(null);
  const world = useRef<LetterWorld | null>(null);
  const frame = useRef(0);
  const [loose, setLoose] = useState(false);
  const [up, setUp] = useState(true);

  const glyphs = () => Array.from(stage.current?.querySelectorAll<HTMLElement>('h2 [data-glyph]') ?? []);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    world.current?.dispose();
    world.current = null;
  }, []);

  const restore = useCallback(() => {
    stop();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    gsap.to(glyphs(), {
      x: 0,
      y: 0,
      rotation: 0,
      duration: reduced ? 0 : 1.1,
      ease: 'back.out(1.3)',
      stagger: 0.012,
      clearProps: 'transform',
    });
    setLoose(false);
    setUp(true);
  }, [stop]);

  const release = useCallback(async (x?: number, y?: number) => {
    const host = stage.current;
    if (!host || world.current) return;
    const rapier = await preloadRapier();
    if (world.current) return;
    gsap.killTweensOf(glyphs());
    gsap.set(glyphs(), { clearProps: 'transform' });
    const w = new LetterWorld(rapier, host, glyphs(), 64);
    world.current = w;
    w.setGravity(G);
    w.shatter(x ?? host.clientWidth / 2, y ?? host.clientHeight * 0.7);
    setLoose(true);
    let last = performance.now();
    const tick = (now: number) => {
      w.update(Math.min(0.05, (now - last) / 1000));
      last = now;
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, []);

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
  }, [loose, restore]);
  useEffect(() => stop, [stop]);

  const local = (event: PointerEvent) => {
    const box = stage.current!.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top] as const;
  };

  const down = async (event: PointerEvent<HTMLElement>) => {
    const glyph = (event.target as HTMLElement).closest<HTMLElement>('[data-glyph]');
    if (!glyph) return;
    const [x, y] = local(event);
    const { currentTarget, pointerId } = event;
    if (!world.current) await release(x, y);
    if (world.current?.grab(glyph, x, y) && currentTarget.isConnected) currentTarget.setPointerCapture(pointerId);
  };

  const flip = () => {
    if (!world.current) {
      void release();
      return;
    }
    world.current.setGravity(up ? -G : G);
    setUp(!up);
  };

  return (
    <section
      ref={stage}
      className={styles.section}
      aria-labelledby="cta-title"
      data-loose={loose}
      onPointerDown={down}
      onPointerMove={(e) => world.current?.moveHand(...local(e))}
      onPointerUp={() => world.current?.drop()}
      onPointerCancel={() => world.current?.drop()}
    >
      <MassType as="h2" id="cta-title" lines={['READY TO', 'DEFY YOUR', 'INTUITION?']} label="Ready to defy your intuition?" fit reactive={false} profile={profile} weight={700} className={styles.title} />
      <div className={styles.foot}>
        <ButtonLink to="/experiments" className={styles.cta}>
          Start experimenting
        </ButtonLink>
        <div className={styles.toys}>
          <button type="button" onClick={flip}>
            {!loose ? 'Let the letters go' : up ? 'Make them fall down' : 'Make them fall up'}
          </button>
          {loose && (
            <button type="button" onClick={restore}>
              Put them back
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
