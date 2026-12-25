import { MastDrop } from '@/components/about/MastDrop';
import { Questions } from '@/components/about/Questions';
import { Still } from '@/components/about/Still';
import { TransitionLink } from '@/components/layout/PageTransition';
import { ButtonLink } from '@/components/ui/Button';
import { MassType, ramp } from '@/components/ui/MassType';
import { Reveal } from '@/components/ui/Reveal';
import styles from './About.module.css';

const profile = ramp(-0.7, 0.9);

const COMPUTED = [
  ['Every throw, bounce, stack and swing', 'A rigid-body engine solves them in fixed steps, 240 a second in the collision and orbit labs. Repeat an experiment exactly and you get exactly the same result.'],
  ['The pull between bodies', 'Newton’s inverse-square law, worked out between the masses again at every step.'],
  ['The numbers in the Universe', 'Masses, radii and distances are published measurements. Surface gravity, escape speed and falling time are worked out from them.'],
];
const SIMPLIFIED = [
  ['Size and distance', 'Drawn to scale, our nine objects would be nine specks in the dark, so sizes and spacing are only suggestive.'],
  ['Time', 'A year in the orbit lab lasts seconds. The shapes and the ratios are right. The clock is not.'],
  ['The scenery', 'Clouds, craters and the glow around the black hole are generated to look plausible. Only Earth’s coastlines come from a map.'],
];

export default function About() {
  return (
    <>
      <header className={styles.hero}>
        <Still src="break.webp" alt="A strobe photograph from the collision lab. A copper sphere has just scattered a group of steel ones, and each leaves a trail of exposures." width={1920} height={1200} className={styles.heroStill} position="60% 100%" eager />
        <div className={`wrap ${styles.heroCopy}`}>
          <MassType as="h1" lines={['A GOOD PLACE', 'TO BE WRONG', 'ABOUT PHYSICS']} label="A good place to be wrong about physics" profile={profile} width={92} accrete />
        </div>
      </header>

      <section className={`wrap ${styles.philosophy}`} aria-label="Philosophy">
        <div className={styles.philosophyText}>
          <p className={styles.big}>
            You already have a theory of physics. It is how you catch keys and cross a road. It is also wrong in some interesting places. It says that heavy things fall faster, that motion wears out by itself, and that an orbit needs an engine.
          </p>
          <div className={styles.aside}>
            <p>
              Nobody can be argued out of an intuition. It has to be replaced by a better one, and that takes a few dozen tries with something that answers honestly.
            </p>
            <p>That is what GRAVITY LAB is for. We don’t start with the formula. We start with the shove, and let the formula explain what you felt.</p>
          </div>
        </div>
        <Still src="cradle-portrait.webp" alt="Newton’s cradle with the last ball swinging out." width={668} height={668} className={styles.portrait} />
      </section>

      <section className={styles.method} aria-labelledby="method-title">
        <div className={`wrap ${styles.methodHead}`}>
          <h2 id="method-title">Guess first</h2>
          <p>Watching a demonstration teaches surprisingly little. Committing to an answer beforehand changes that, because now you want to know. Try it.</p>
        </div>
        <Reveal>
          <MastDrop />
        </Reveal>
        <p className={`wrap ${styles.methodNote}`}>
          Galileo argued this case in 1632. Pierre Gassendi settled it eight years later by dropping stones from the mast of a galley under way off Marseille.
        </p>
      </section>

      <section className={styles.mission} aria-labelledby="mission-title">
        <Still src="lattice.webp" alt="A glowing grid bends under a heavy steel sphere while smaller marbles circle it." width={1600} height={1000} className={styles.missionStill} drift={0.18} position="70% 60%" />
        <div className={styles.missionCopy}>
          <h2 id="mission-title">Our mission</h2>
          <p className={styles.big}>Make the laws of motion something you have handled, not something you were told.</p>
          <p>So every control changes the real simulation, every object can be picked up, and nothing here is a video. When something surprises you, there is a slider next to it that lets you find out why.</p>
        </div>
      </section>

      <section className={styles.vision} aria-labelledby="vision-title">
        <div className={styles.visionCopy}>
          <h2 id="vision-title">Our vision</h2>
          <p className={styles.big}>A question about how the world works should be answered with “try it”.</p>
          <p>In a classroom, on a train, at a kitchen table. No equipment, no safety goggles, and no penalty for dropping a planet into a star.</p>
        </div>
        <Still src="saturn.webp" alt="Saturn and its rings, with the planet’s shadow falling across them." width={1600} height={1100} className={styles.visionStill} position="70% 50%" />
      </section>

      <section className={`wrap ${styles.questions}`} aria-labelledby="questions-title">
        <Reveal className={styles.questionsHead}>
          <h2 id="questions-title">Curiosity, with dates</h2>
          <p>Six questions that sounded simple. Each time somebody went and checked, once with a jar of water. You can check too.</p>
        </Reveal>
        <Questions />
      </section>

      <section className={`wrap ${styles.honesty}`} aria-labelledby="honesty-title">
        <h2 id="honesty-title">What is computed, and what is drawn</h2>
        <div className={styles.ledger}>
          <div>
            <h3>Computed</h3>
            <dl>
              {COMPUTED.map(([term, text]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h3>Simplified</h3>
            <dl>
              {SIMPLIFIED.map(([term, text]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className={styles.end}>
          <p>Found something that behaves wrongly? That is the best kind of message.</p>
          <ButtonLink to="/contact">Write to us</ButtonLink>
          <TransitionLink to="/experiments" className="link">
            Or go and be wrong about something
          </TransitionLink>
        </div>
      </section>
    </>
  );
}
