import { useMotionValueEvent, useScroll } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { TransitionLink } from '@/components/layout/PageTransition';
import { QUESTIONS } from '@/data/questions';
import { clamp, lerp } from '@/lib/math';
import styles from './Questions.module.css';


/** The large year is a clock driven by the scroll: it runs through every year in between. */
export function Questions() {
  const list = useRef<HTMLOListElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const { scrollY } = useScroll();

  const update = () => {
    const items = Array.from(list.current?.children ?? []) as HTMLElement[];
    if (!items.length || !clock.current) return;
    const line = window.innerHeight * 0.42;
    const tops = items.map((el) => el.getBoundingClientRect().top);
    let year = QUESTIONS[0].year;
    items.forEach((el, i) => {
      if (tops[i] > line) return;
      const next = QUESTIONS[i + 1];
      if (!next) {
        year = QUESTIONS[i].year;
        return;
      }
      // Hold on each date while its text is being read, then run to the next.
      const through = clamp((line - tops[i]) / (tops[i + 1] - tops[i]), 0, 1);
      year = lerp(QUESTIONS[i].year, next.year, clamp((through - 0.62) / 0.38, 0, 1));
      el.toggleAttribute('data-past', through >= 1);
    });
    const text = String(Math.round(year));
    if (clock.current.textContent !== text) clock.current.textContent = text;
    clock.current.style.fontVariationSettings = `'wdth' ${lerp(60, 118, (year - 1604) / 411).toFixed(1)}, 'wght' ${lerp(280, 820, (year - 1604) / 411).toFixed(0)}`;
  };
  useMotionValueEvent(scrollY, 'change', update);
  useEffect(() => {
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return (
    <div className={styles.root}>
      <div className={styles.clock} aria-hidden="true">
        <span ref={clock}>{QUESTIONS[0].year}</span>
      </div>
      <ol ref={list} className={styles.list}>
        {QUESTIONS.map((q) => (
          <li key={q.year}>
            <p className={styles.who}>
              {q.who}, <time dateTime={String(q.year)}>{q.when ? q.when.toLowerCase() : q.year}</time>
            </p>
            <h3>{q.question}</h3>
            <p className={styles.answer}>{q.answer}</p>
            <TransitionLink to={q.to} className={styles.try}>
              {q.action}
              <ArrowRight size={18} aria-hidden="true" />
            </TransitionLink>
          </li>
        ))}
      </ol>
    </div>
  );
}
