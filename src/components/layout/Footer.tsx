import { ArrowUp, ArrowUpRight } from 'lucide-react';
import { useRef } from 'react';
import { MassType, ramp } from '@/components/ui/MassType';
import { AUTHOR, EXPERIMENT_NAV, LAB_NAV, PRIMARY_NAV, SOCIAL_LINKS } from '@/data/navigation';
import { useApp } from '@/store/app';
import styles from './Footer.module.css';
import { TransitionLink } from './PageTransition';
import { lessMotion } from '@/hooks/useMediaQuery';

const profile = ramp(-0.75, 0.75);

export function Footer() {
  const menuOpen = useApp((s) => s.menuOpen);
  const launch = useRef<HTMLSpanElement>(null);

  const toTop = () => {
    const reduced = lessMotion();
    if (!reduced) {
      launch.current?.animate(
        [{ transform: 'none' }, { transform: 'translateY(5px)', offset: 0.2 }, { transform: 'translateY(-120px)', opacity: 0, offset: 0.7 }, { transform: 'translateY(30px)', opacity: 0, offset: 0.71 }, { transform: 'none', opacity: 1 }],
        { duration: 1100, easing: 'cubic-bezier(.5,0,.3,1)' },
      );
    }
    window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
    document.getElementById('main')?.focus({ preventScroll: true });
  };

  return (
    <footer className={styles.footer} inert={menuOpen}>
      <div className="wrap">
        <div className={styles.top}>
          <p className={styles.tagline}>Explore the laws of another dimension.</p>
          <nav aria-label="Footer" className={styles.columns}>
            <div>
              <h2>Site</h2>
              <ul>
                {PRIMARY_NAV.slice(0, 3).map((item) => (
                  <li key={item.to}>
                    <TransitionLink to={item.to}>{item.label}</TransitionLink>
                  </li>
                ))}
                {LAB_NAV.map((item) => (
                  <li key={item.to}>
                    <TransitionLink to={item.to}>{item.label}</TransitionLink>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2>Laboratories</h2>
              <ul>
                {EXPERIMENT_NAV.map((item) => (
                  <li key={item.to}>
                    <TransitionLink to={item.to}>{item.label}</TransitionLink>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2>Elsewhere</h2>
              <ul>
                {SOCIAL_LINKS.map((item) => (
                  <li key={item.label}>
                    <a href={item.href} target="_blank" rel="noreferrer">
                      {item.label}
                      <ArrowUpRight size={14} aria-hidden="true" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        </div>
        <MassType as="div" lines={['GRAVITY LAB']} fit profile={profile} className={styles.wordmark} />
        <div className={styles.base}>
          <p>
            © {new Date().getFullYear()} GRAVITY LAB. A concept project by{' '}
            <a href={AUTHOR.href} target="_blank" rel="noreferrer" className={styles.author}>
              {AUTHOR.name}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            . All forces simulated.
          </p>
          <button type="button" className={styles.toTop} onClick={toTop}>
            Back to top
            <span className={styles.ball} ref={launch} aria-hidden="true">
              <ArrowUp size={16} />
            </span>
          </button>
        </div>
      </div>
    </footer>
  );
}
