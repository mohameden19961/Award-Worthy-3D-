import { motion } from 'framer-motion';
import { ArrowDown } from 'lucide-react';
import { TransitionLink } from '@/components/layout/PageTransition';
import { CanvasScene } from '@/components/three/CanvasScene';
import { ButtonLink } from '@/components/ui/Button';
import { MassType, well } from '@/components/ui/MassType';
import { HeroScene } from '@/scenes/HeroScene';
import { useApp } from '@/store/app';
import { asset } from '@/lib/asset';
import styles from './Hero.module.css';

/** The headline's resting mass gathers under the sphere. */
const profile = well(0.66, 0.2, 0.9);

export function Hero() {
  const ready = useApp((s) => s.ready);
  return (
    <section className={styles.hero} aria-label="Introduction">
      <CanvasScene
        className={styles.canvas}
        label="A large sphere of liquid metal floats among smaller metallic bodies that orbit it. Its surface bulges toward your pointer."
        camera={{ position: [0, 0.5, 11.4], fov: 38, near: 0.1, far: 80 }}
        poster={asset('renders/sphere.webp')}
        keepAlive
      >
        <HeroScene />
      </CanvasScene>
      <div className={styles.shade} aria-hidden="true" />
      <div className={styles.content}>
        <MassType as="h1" lines={['THE UNIVERSE', 'IS YOUR PLAYGROUND.']} label="The universe is your playground." fit accrete profile={profile} weight={640} className={styles.title} />
        <motion.div
          className={styles.row}
          initial={{ opacity: 0, y: -20 }}
          animate={ready ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.9, delay: 0.55, ease: [0.16, 1, 0.3, 1] }}
        >
          <p className={styles.intro}>
            Discover the invisible forces shaping our universe. Experiment, interact, and experience physics beyond the ordinary.
          </p>
          <div className={styles.actions}>
            <ButtonLink to="/experiments">Explore the lab</ButtonLink>
            <ButtonLink to="/#science" variant="outline" icon={ArrowDown}>
              Discover the science
            </ButtonLink>
          </div>
          <TransitionLink to="/#play" className={styles.scroll} aria-label="Scroll to the first experiment">
            <span />
          </TransitionLink>
        </motion.div>
      </div>
    </section>
  );
}
