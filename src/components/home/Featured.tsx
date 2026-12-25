import { ButtonLink } from '@/components/ui/Button';
import { CanvasScene } from '@/components/three/CanvasScene';
import { MassType, ramp, well, type MassProfile } from '@/components/ui/MassType';
import { Reveal } from '@/components/ui/Reveal';
import { EXPERIMENTS } from '@/data/experiments';
import { CollisionPreviewScene, GravityPreviewScene, OrbitsPreviewScene } from '@/scenes/FeaturedScenes';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { asset } from '@/lib/asset';
import styles from './Featured.module.css';

const { gravity, collision, orbits } = EXPERIMENTS;

// Each title's weight is distributed the way its physics works.
const sink = well(0.55, 0.16, 1);
const impact = ramp(1.1, -0.8);
const ellipse: MassProfile = (u) => Math.cos(u * Math.PI * 2) * 0.8;

export function Featured() {
  const phone = useIsMobile();
  return (
    <section className={styles.section} aria-labelledby="labs-title">
      <Reveal className={`wrap ${styles.intro}`}>
        <h2 id="labs-title">Your intuition was trained in one room, under one gravity. Three laboratories retrain it.</h2>
      </Reveal>

      <article className={styles.gravity}>
        <CanvasScene
          className={styles.fill}
          camera={{ fov: 42, position: [0, 5.6, 12.5] }}
          label="A glowing grid sags under a heavy metal sphere that follows your pointer. Smaller marbles circle in the dent."
          poster={asset('renders/lattice.webp')}
        >
          <GravityPreviewScene />
        </CanvasScene>
        <div className={styles.gravityCopy}>
          <MassType as="h3" lines={gravity.lines} label={gravity.title} profile={sink} width={100} />
          <Reveal>
            <p>
              <strong>{gravity.question}</strong> {gravity.summary}
            </p>
            <ButtonLink to={gravity.to}>{gravity.cta}</ButtonLink>
          </Reveal>
        </div>
      </article>

      <article className={`wrap ${styles.collision}`}>
        <CanvasScene
          className={styles.portrait}
          camera={{ fov: 34, position: [-3.1, 1.5, 10.4] }}
          cursor
          label="A Newton’s cradle of five steel balls. Pull one back and let it go."
          poster={asset('renders/cradle-portrait.webp')}
        >
          <CollisionPreviewScene />
        </CanvasScene>
        <div className={styles.collisionCopy}>
          <MassType as="h3" lines={collision.lines} label={collision.title} profile={impact} width={92} />
          <Reveal>
            <p>
              <strong>{collision.question}</strong> {collision.summary}
            </p>
            <ButtonLink to={collision.to} variant="outline">
              {collision.cta}
            </ButtonLink>
          </Reveal>
        </div>
      </article>

      <article className={styles.orbits}>
        <CanvasScene
          className={styles.fill}
          camera={{ fov: 40, position: [0, 8.5, 13.5] }}
          label="Four planets travel ellipses around a bright star. A shaded sector behind two of them always covers the same area."
          poster={asset('renders/orbits.webp')}
        >
          <OrbitsPreviewScene />
        </CanvasScene>
        <div className={`wrap ${styles.orbitsCopy}`}>
          <MassType as="h3" lines={phone ? ['ORBITAL', 'MECHANICS'] : ['ORBITAL MECHANICS']} label={orbits.title} profile={ellipse} fit />
          <Reveal className={styles.orbitsText}>
            <p>
              <strong>{orbits.question}</strong> {orbits.summary}
            </p>
            <ButtonLink to={orbits.to}>{orbits.cta}</ButtonLink>
          </Reveal>
        </div>
      </article>
    </section>
  );
}
