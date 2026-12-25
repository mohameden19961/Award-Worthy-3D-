import { motion } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { ButtonLink } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Logo';
import { PRIMARY_NAV } from '@/data/navigation';
import { useApp } from '@/store/app';
import styles from './Header.module.css';
import { MobileNavigation } from './Navigation';
import { TransitionLink } from './PageTransition';

export const isActive = (to: string, pathname: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to));

export function Header() {
  const { pathname } = useLocation();
  const [settled, setSettled] = useState(false);
  const ready = useApp((s) => s.ready);
  const sound = useApp((s) => s.sound);
  const toggleSound = useApp((s) => s.toggleSound);

  useEffect(() => {
    const onScroll = () => setSettled(window.scrollY > 48);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={styles.header} data-settled={settled} data-ready={ready}>
      <TransitionLink to="/" className={styles.brand} aria-label="GRAVITY LAB, home">
        <Logo />
        <span>GRAVITY LAB</span>
      </TransitionLink>

      <nav className={styles.nav} aria-label="Primary">
        <ul>
          {PRIMARY_NAV.map((item) => {
            const active = isActive(item.to, pathname);
            return (
              <li key={item.to}>
                <TransitionLink to={item.to} aria-current={active ? 'page' : undefined}>
                  {item.label}
                  {active && (
                    <motion.span layoutId="nav-mass" className={styles.mass} transition={{ type: 'spring', stiffness: 260, damping: 20 }} />
                  )}
                </TransitionLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className={styles.actions}>
        <button type="button" className={styles.sound} onClick={toggleSound} aria-pressed={sound} aria-label="Impact sounds" title={sound ? 'Mute impacts' : 'Hear impacts'}>
          {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
        <ButtonLink to="/experiments" size="sm" className={styles.cta}>
          Enter the Lab
        </ButtonLink>
        <MobileNavigation />
      </div>
    </header>
  );
}
