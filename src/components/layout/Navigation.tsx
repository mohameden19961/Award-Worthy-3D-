import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { EXPERIMENT_NAV, PRIMARY_NAV } from '@/data/navigation';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { isActive } from '@/routes';
import { useApp } from '@/store/app';
import styles from './Navigation.module.css';
import { TransitionLink } from './PageTransition';

const MENU = [...PRIMARY_NAV, { to: '/contact', label: 'Contact' }] as const;

/**
 * Full-screen menu for small screens. Links drop in and stack, heaviest last.
 * While it is open the page behind it is inert, so only the header and the menu can be reached.
 */
export function MobileNavigation() {
  const open = useApp((s) => s.menuOpen);
  const setOpen = useApp((s) => s.setMenu);
  const { pathname } = useLocation();
  const reduced = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [pathname, setOpen]);

  useEffect(() => {
    if (!open) return;
    const opener = trigger.current;
    document.body.dataset.locked = 'true';
    const focusables = () => [opener, ...(panel.current?.querySelectorAll<HTMLElement>('a, button') ?? [])].filter(Boolean) as HTMLElement[];
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        opener?.focus();
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? index - 1 : index + 1;
      event.preventDefault();
      items[(next + items.length) % items.length]?.focus();
    };
    const wide = window.matchMedia('(min-width: 960px)');
    const onWide = () => wide.matches && setOpen(false);
    window.addEventListener('keydown', onKey);
    wide.addEventListener('change', onWide);
    return () => {
      delete document.body.dataset.locked;
      window.removeEventListener('keydown', onKey);
      wide.removeEventListener('change', onWide);
    };
  }, [open, setOpen]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? 'Close menu' : 'Open menu'}
        onClick={() => setOpen(!open)}
      >
        <span data-open={open} />
        <span data-open={open} />
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              id="mobile-menu"
              ref={panel}
              className={styles.panel}
              initial={reduced ? { opacity: 0 } : { clipPath: 'inset(0 0 100% 0)' }}
              animate={reduced ? { opacity: 1 } : { clipPath: 'inset(0 0 0% 0)' }}
              exit={reduced ? { opacity: 0 } : { clipPath: 'inset(100% 0 0% 0)' }}
              transition={{ duration: 0.5, ease: [0.5, 0, 0.2, 1] }}
            >
              <nav aria-label="Mobile">
                <ul className={styles.links}>
                  {MENU.map((item, i) => (
                    <motion.li
                      key={item.to}
                      initial={reduced ? false : { y: -160 - i * 30, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 210, damping: 19, delay: 0.12 + (MENU.length - i) * 0.05 }}
                    >
                      <TransitionLink
                        to={item.to}
                        aria-current={isActive(item.to, pathname) ? 'page' : undefined}
                        style={{ fontVariationSettings: `'wdth' ${66 + i * 16}, 'wght' ${380 + i * 110}` }}
                        onClick={() => setOpen(false)}
                      >
                        {item.label}
                      </TransitionLink>
                    </motion.li>
                  ))}
                </ul>
                <p className={styles.caption}>Go straight to a lab</p>
                <ul className={styles.labs}>
                  {EXPERIMENT_NAV.map((item) => (
                    <li key={item.to}>
                      <TransitionLink to={item.to} onClick={() => setOpen(false)}>
                        {item.label}
                      </TransitionLink>
                    </li>
                  ))}
                </ul>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
