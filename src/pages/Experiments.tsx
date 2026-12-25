import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Search, X } from 'lucide-react';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { KeplerSweep, NeedleField, StrobeBounce } from '@/components/experiments/Previews';
import { TransitionLink } from '@/components/layout/PageTransition';
import { ButtonLink } from '@/components/ui/Button';
import { MassType, ramp, well, type MassProfile } from '@/components/ui/MassType';
import { Reveal } from '@/components/ui/Reveal';
import { EXPERIMENTS, STUDIES, TOPICS, type Topic } from '@/data/experiments';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import styles from './Experiments.module.css';

const { gravity, collision, orbits } = EXPERIMENTS;
const wave: MassProfile = (u, t) => Math.sin(u * 5 - t * 0.7) * 0.8;
const sink = well(0.55, 0.16, 1);
const impact = ramp(1.1, -0.8);
const ellipse: MassProfile = (u) => Math.cos(u * Math.PI * 2) * 0.8;

function StudyList() {
  const reduced = useReducedMotion();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<Topic | 'all'>('all');
  const search = useDeferredValue(query.trim().toLowerCase());

  const found = useMemo(
    () =>
      STUDIES.filter((s) => {
        if (topic !== 'all' && !s.topics.includes(topic)) return false;
        const text = `${s.title} ${s.watch} ${EXPERIMENTS[s.lab].title} ${s.topics.join(' ')}`.toLowerCase();
        return search.split(/\s+/).every((word) => text.includes(word));
      }),
    [search, topic],
  );
  const clear = () => {
    setQuery('');
    setTopic('all');
    input.current?.focus();
  };

  return (
    <section id="studies" className={`wrap ${styles.studies}`} aria-labelledby="studies-title">
      <div className={styles.studiesHead}>
        <h2 id="studies-title">Ten things to try first</h2>
        <p>Each one opens a laboratory with the experiment already set up. Everything stays adjustable once you are inside.</p>
      </div>

      <div className={styles.filters}>
        <div className={styles.search}>
          <Search size={18} aria-hidden="true" />
          <input ref={input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search, for example “moon”" aria-label="Search studies" aria-controls="study-results" />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
              <X size={16} />
            </button>
          )}
        </div>
        <div className={styles.topics} role="group" aria-label="Filter by topic">
          {TOPICS.map((t) => (
            <button key={t.value} type="button" aria-pressed={topic === t.value} onClick={() => setTopic(t.value)}>
              {t.label}
            </button>
          ))}
        </div>
        <p className={styles.count} role="status">
          {found.length === STUDIES.length ? `${STUDIES.length} studies` : `${found.length} of ${STUDIES.length}`}
        </p>
      </div>

      <ul id="study-results" className={styles.list}>
        <AnimatePresence initial={false} mode="popLayout">
          {found.map((s) => (
            <motion.li
              key={s.id}
              layout={reduced ? false : 'position'}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ layout: { type: 'spring', stiffness: 380, damping: 36 }, opacity: { duration: 0.25 } }}
            >
              <TransitionLink to={s.to} className={styles.row} style={{ '--accent': EXPERIMENTS[s.lab].accent } as React.CSSProperties}>
                <span className={styles.rowTitle}>{s.title}</span>
                <span className={styles.rowWatch}>{s.watch}</span>
                <span className={styles.rowLab}>
                  <i aria-hidden="true" />
                  {EXPERIMENTS[s.lab].title}
                </span>
                <ArrowRight size={20} aria-hidden="true" />
              </TransitionLink>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {found.length === 0 && (
        <div className={styles.empty}>
          <p>
            Nothing matches{query.trim() ? ` “${query.trim()}”` : ''}
            {topic !== 'all' ? ` under ${TOPICS.find((t) => t.value === topic)!.label.toLowerCase()}` : ''}. Try “fall”, “planet” or “bounce”.
          </p>
          <button type="button" className="link" onClick={clear}>
            Show all ten
          </button>
        </div>
      )}
    </section>
  );
}

export default function Experiments() {
  return (
    <>
      <header className={`wrap ${styles.intro}`}>
        <MassType as="h1" lines={['EXPERIMENTS']} label="Experiments" profile={wave} live fit accrete reactive weight={640} range={44} />
        <div className={styles.introCopy}>
          <p className="lead">Three rooms with working physics inside. Change a number and the room obeys it. Break something and reset it.</p>
          <TransitionLink to="/experiments#studies" className="link">
            Jump to ten ready-made studies
          </TransitionLink>
        </div>
      </header>

      <article className={styles.gravity} aria-labelledby="exp-gravity">
        <div className={styles.field}>
          <NeedleField />
        </div>
        <div className={styles.gravityCopy}>
          <MassType as="h2" id="exp-gravity" lines={gravity.lines} label={gravity.title} profile={sink} width={100} />
          <p>
            <strong>{gravity.question}</strong> {gravity.summary}
          </p>
          <ButtonLink to={gravity.to}>{gravity.cta}</ButtonLink>
        </div>
      </article>

      <article className={`wrap ${styles.collision}`} aria-labelledby="exp-collision">
        <MassType as="h2" id="exp-collision" lines={['COLLISION THEORY']} label={collision.title} profile={impact} width={92} fit />
        <div className={styles.strip}>
          <StrobeBounce />
        </div>
        <Reveal className={styles.collisionCopy}>
          <p>
            <strong>{collision.question}</strong> {collision.summary}
          </p>
          <ButtonLink to={collision.to}>{collision.cta}</ButtonLink>
        </Reveal>
      </article>

      <article className={`wrap ${styles.orbits}`} aria-labelledby="exp-orbits">
        <div className={styles.sweep}>
          <KeplerSweep />
        </div>
        <div className={styles.orbitsCopy}>
          <MassType as="h2" id="exp-orbits" lines={orbits.lines} label={orbits.title} profile={ellipse} width={96} />
          <Reveal>
            <p>
              <strong>{orbits.question}</strong> {orbits.summary}
            </p>
            <ButtonLink to={orbits.to}>{orbits.cta}</ButtonLink>
          </Reveal>
        </div>
      </article>

      <StudyList />
    </>
  );
}
