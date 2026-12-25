import { AnimatePresence, motion } from 'framer-motion';
import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import { Toggle } from '@/components/ui/Toggle';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import type { Choice, Tier } from '@/lib/quality';
import { useApp } from '@/store/app';
import styles from './Settings.module.css';

const NAMES: Record<Tier, string> = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const CHOICES: ReadonlyArray<{ value: Choice; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'ultra', label: 'Ultra' },
];

/** Says what is in use and how fast it really runs, from the same measurement automatic quality follows. */
function PictureReport() {
  const { webgl, software, quality, tier, frames } = useApp();
  if (!webgl) return <p>This browser cannot draw 3D, so the setting has no effect here.</p>;
  const now = frames ? `, ${Math.round(frames.fps)} frames a second` : '';
  return (
    <>
      <p>
        {quality === 'auto' ? `Auto follows the measured speed. Now ${NAMES[tier]}${now}.` : `${NAMES[tier]}${now || '. The speed is measured while a scene is on screen'}.`}
      </p>
      {software && <p>No graphics chip is in use, so the processor draws every scene. Expect slow motion.</p>}
    </>
  );
}

/** Preferences, a disclosure under its button. Nothing behind it is blocked while it is open. */
export function Settings() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { quality, setQuality, shortcuts, setShortcuts, calm, setCalm, sound, toggleSound } = useApp();
  const system = useMediaQuery('(prefers-reduced-motion: reduce)');

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => !root.current?.contains(event.target as Node) && setOpen(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('focusin', outside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('focusin', outside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root} className={styles.settings}>
      <button ref={trigger} type="button" className={styles.trigger} aria-expanded={open} aria-controls="settings" aria-label="Settings" title="Settings" onClick={() => setOpen((v) => !v)}>
        <SlidersHorizontal size={18} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id="settings"
            role="group"
            aria-label="Settings"
            className={styles.panel}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          >
            <Segmented legend="Picture quality" options={CHOICES} value={quality} onChange={setQuality} />
            <div className={styles.report}>
              <PictureReport />
            </div>
            <Toggle label={system ? 'Less motion (on in your system)' : 'Less motion'} checked={calm || system} onChange={setCalm} />
            <Toggle label="Impact sounds" checked={sound} onChange={toggleSound} />
            <Toggle label="Single-key shortcuts in the labs" checked={shortcuts} onChange={setShortcuts} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
