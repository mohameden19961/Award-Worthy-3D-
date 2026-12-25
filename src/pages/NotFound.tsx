import { useEffect, useRef } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { TransitionLink } from '@/components/layout/PageTransition';
import { MassType, well } from '@/components/ui/MassType';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { useLooseLetters } from '@/hooks/useLooseLetters';
import { useApp } from '@/store/app';
import styles from './NotFound.module.css';

const profile = well(0.5, 0.2, 1);

export default function NotFound() {
  const stage = useRef<HTMLElement>(null);
  const ready = useApp((s) => s.ready);
  const reduced = useReducedMotion();
  const { loose, release, restore, handlers } = useLooseLetters(stage, 0);

  // Nothing holds this page down, so after a moment it drifts.
  useEffect(() => {
    if (!ready || reduced) return;
    const id = window.setTimeout(() => void release(), 1600);
    return () => window.clearTimeout(id);
  }, [ready, reduced, release]);

  return (
    <section ref={stage} className={styles.stage} data-loose={loose} {...handlers}>
      <MassType as="div" lines={['404']} fit reactive={false} profile={profile} decorative className={styles.code} />
      <div className={styles.copy}>
        <h1>This page reached escape velocity</h1>
        <p>There is nothing at this address, and nothing pulling it back. The link may be old, or the address may have a typo.</p>
        <div className={styles.actions}>
          <ButtonLink to="/">Return to the lab</ButtonLink>
          <TransitionLink to="/experiments" className="link">
            See the experiments
          </TransitionLink>
          {loose && (
            <button type="button" className="link" onClick={restore}>
              Put the numbers back
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
