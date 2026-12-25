import type { ReactNode } from 'react';
import { CollisionDiagram } from '@/components/diagrams/CollisionDiagram';
import { FreeFall } from '@/components/diagrams/FreeFall';
import { InverseSquare } from '@/components/diagrams/InverseSquare';
import { Pendulum } from '@/components/diagrams/Pendulum';
import { MassType, ramp, type MassProfile } from '@/components/ui/MassType';
import { Reveal } from '@/components/ui/Reveal';
import styles from './Science.module.css';

interface Topic {
  word: string;
  /** Mass distribution that acts the word out. */
  profile: MassProfile;
  live?: boolean;
  equation: ReactNode;
  reading: string;
  body: string;
  diagram: ReactNode;
}

const TOPICS: Topic[] = [
  {
    word: 'GRAVITY',
    // Everything falls toward one point.
    profile: (u) => 1.5 * Math.exp(-((u - 0.5) ** 2) / 0.03) - 0.4,
    equation: (
      <>
        F <b>=</b> G{' '}
        <span className="frac">
          <span>
            M m
          </span>
          <span>
            r<sup><b>2</b></sup>
          </span>
        </span>
      </>
    ),
    reading: 'The pull grows with both masses and thins out with the square of the distance between them.',
    body: 'You are pulling on the Moon right now. The Moon is pulling back with exactly the same force. The only reason you do not notice is that one of you is much harder to move.',
    diagram: <InverseSquare />,
  },
  {
    word: 'MOTION',
    // Speeds up from left to right.
    profile: ramp(-1, 1.1),
    equation: (
      <>
        y <b>=</b>{' '}
        <span className="frac">
          <span>
            <b>1</b>
          </span>
          <span>
            <b>2</b>
          </span>
        </span>{' '}
        g t<sup><b>2</b></sup>
      </>
    ),
    reading: 'Under steady gravity, the distance fallen grows with the square of the time.',
    body: 'Falling and travelling sideways are two separate stories told by the same object. Gravity writes only the first one, which is why a bullet fired level and a bullet dropped reach the ground together.',
    diagram: <FreeFall />,
  },
  {
    word: 'ENERGY',
    // Sloshes from end to end, total unchanged.
    profile: (u, t) => Math.cos(u * Math.PI) * Math.cos(t * 1.7) * 1.2,
    live: true,
    equation: (
      <>
        <span className="frac">
          <span>
            <b>1</b>
          </span>
          <span>
            <b>2</b>
          </span>
        </span>{' '}
        m v<sup><b>2</b></sup> <b>+</b> m g h <b>=</b> <b>constant</b>
      </>
    ),
    reading: 'What speed gives up, height gains, until friction takes its share.',
    body: 'Energy is bookkeeping, and the books always balance. A pendulum at the top of its swing has not lost its speed. It has deposited it in height, and withdraws it again on the way down.',
    diagram: <Pendulum />,
  },
  {
    word: 'MOMENTUM',
    // A pulse of mass travels through the word and is handed from letter to letter.
    profile: (u, t) => {
      const at = ((t * 0.38) % 1.5) - 0.25;
      return 1.7 * Math.exp(-((u - at) ** 2) / 0.018);
    },
    live: true,
    equation: (
      <>
        m<sub><b>1</b></sub>v<sub><b>1</b></sub> <b>+</b> m<sub><b>2</b></sub>v<sub><b>2</b></sub> <b>=</b> m<sub><b>1</b></sub>v′<sub><b>1</b></sub> <b>+</b> m<sub><b>2</b></sub>v′<sub><b>2</b></sub>
      </>
    ),
    reading: 'Add up mass times velocity before a collision and after it. The two sums are equal.',
    body: 'A slow lorry and a fast motorbike can carry the same momentum. In a collision it moves from one body to the other, and the universe has never been caught misplacing any.',
    diagram: <CollisionDiagram />,
  },
];

export function Science() {
  return (
    <section id="science" className={styles.section} aria-labelledby="science-title">
      <div className="wrap">
        <Reveal className={styles.intro}>
          <h2 id="science-title">Four ideas run every simulation on this site.</h2>
          <p className="lead">None of them needs a degree. Each diagram below is live, so argue with it.</p>
        </Reveal>
        {TOPICS.map((topic) => (
          <article key={topic.word} className={styles.topic}>
            <MassType as="h3" lines={[topic.word]} label={topic.word.charAt(0) + topic.word.slice(1).toLowerCase()} fit profile={topic.profile} live={topic.live} className={styles.word} />
            <div className={styles.body}>
              <Reveal className={styles.text}>
                <p className={`math ${styles.equation}`}>{topic.equation}</p>
                <p className={styles.reading}>{topic.reading}</p>
                <p>{topic.body}</p>
              </Reveal>
              <Reveal delay={0.1} className={styles.diagram}>
                {topic.diagram}
              </Reveal>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
