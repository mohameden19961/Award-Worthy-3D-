import { useRef, useState } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { MassType, ramp } from '@/components/ui/MassType';
import { useLooseLetters } from '@/hooks/useLooseLetters';
import styles from './FinalCta.module.css';

const G = 14;
const profile = ramp(0.55, -0.55);

/** The closing headline is made of rigid bodies. Touch it and it stops obeying. */
export function FinalCta() {
  const stage = useRef<HTMLElement>(null);
  const { loose, release, restore, handlers, setGravity } = useLooseLetters(stage, G);
  const [up, setUp] = useState(true);

  const flip = () => {
    if (!loose) {
      setUp(true);
      void release();
      return;
    }
    setGravity(up ? -G : G);
    setUp(!up);
  };

  return (
    <section ref={stage} className={styles.section} aria-labelledby="cta-title" data-loose={loose} {...handlers}>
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
