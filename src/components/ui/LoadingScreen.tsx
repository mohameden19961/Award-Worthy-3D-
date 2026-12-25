import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/store/app';
import styles from './LoadingScreen.module.css';

const WORD = Array.from('GRAVITY LAB');
/** The wordmark needs about a second to form. Time already spent on a slow line counts toward it. */
const FORMING_MS = 1100;
const MIN_VISIBLE_MS = 300;
const GIVE_UP_MS = 9000;

interface Props {
  /** Real work to wait for. The bar advances as each one finishes. */
  tasks: Array<() => Promise<unknown>>;
  note: string;
}

/**
 * The wordmark accretes: glyphs start as hairlines and gain mass as real assets
 * arrive. A stalled task never traps the visitor, the screen gives up by itself.
 */
export function LoadingScreen({ tasks, note }: Props) {
  const [open, setOpen] = useState(true);
  const setReady = useApp((s) => s.setReady);
  const word = useRef<HTMLParagraphElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let settled = 0;
    const jobs = tasks.map((task) =>
      task()
        .catch(() => undefined)
        .finally(() => (settled += 1)),
    );
    const begin = performance.now(); // Milliseconds since the address was opened.
    const least = Math.max(MIN_VISIBLE_MS, FORMING_MS - begin);
    let finished = false;
    void Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, GIVE_UP_MS))]).then(() => (finished = true));

    let shown = 0;
    let last = begin;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const elapsed = now - begin;
      const real = finished ? 1 : settled / tasks.length;
      const target = Math.min(real, elapsed / least);
      // Creep a little while a long task runs, so the screen never looks frozen.
      const creep = Math.min(0.92, target + 0.12 * (1 - Math.exp(-elapsed / 2500)));
      const goal = finished ? target : creep;
      shown += (goal - shown) * (1 - Math.exp(-8 * dt));
      if (finished && elapsed > least && shown > 0.985) shown = 1;

      word.current?.querySelectorAll<HTMLSpanElement>('span').forEach((glyph, i) => {
        const local = Math.min(1, Math.max(0, shown * 1.7 - (i / WORD.length) * 0.7));
        glyph.style.fontVariationSettings = `'wdth' ${50 + local * 72}, 'wght' ${100 + local * 620}`;
      });
      if (bar.current) {
        bar.current.setAttribute('aria-valuenow', String(Math.round(shown * 100)));
        bar.current.style.setProperty('--p', String(shown));
      }
      if (shown < 1) requestAnimationFrame(tick);
      else setOpen(false);
    };
    requestAnimationFrame(tick);
  }, [tasks]);

  useEffect(() => {
    if (!open) {
      const t = setTimeout(setReady, 260);
      return () => clearTimeout(t);
    }
    document.body.dataset.locked = 'true';
    return () => {
      delete document.body.dataset.locked;
    };
  }, [open, setReady]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className={styles.screen} exit={{ clipPath: 'inset(100% 0 0 0)' }} transition={{ duration: 0.75, ease: [0.6, 0, 0.3, 1] }}>
          <p className={styles.word} ref={word} aria-hidden="true">
            {WORD.map((c, i) => (
              <span key={i}>{c === ' ' ? '\u00a0' : c}</span>
            ))}
          </p>
          <div className={styles.bar} ref={bar} role="progressbar" aria-label="Loading GRAVITY LAB" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
            <span />
          </div>
          <p className={styles.note}>{note}</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Stands in for a page whose files are on the way. Quick loads never show it. */
export function PageLoading() {
  return (
    <div className={styles.page}>
      <p role="status">Loading</p>
    </div>
  );
}
