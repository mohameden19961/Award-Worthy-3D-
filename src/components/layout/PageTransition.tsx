import gsap from 'gsap';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { useHref, useLocation, useNavigate } from 'react-router';
import { matchRoute } from '@/routes';
import styles from './PageTransition.module.css';

interface TransitionApi {
  go: (to: string) => void;
}

const TransitionContext = createContext<TransitionApi>({ go: () => {} });
export const useTransitionNavigate = () => useContext(TransitionContext).go;

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * The curtain is a heavy sheet. It drops in from the top, covers the old page while
 * the next chunk loads, then keeps falling out of the bottom to reveal the new one.
 * Its hem sags with the fall, so the whole transition obeys the same downward pull.
 */
export function TransitionProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [name, setName] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const sheet = useRef<SVGPathElement>(null);
  const hem = useRef<SVGPathElement>(null);
  const busy = useRef(false);

  const go = useCallback(
    async (to: string) => {
      const target = to.split(/[?#]/)[0] || pathname;
      const hash = to.split('#')[1];
      const route = matchRoute(target);
      if (target === pathname) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const behavior = reduced ? 'instant' : 'smooth';
        flushSync(() => navigate(to));
        if (hash) document.getElementById(hash)?.scrollIntoView({ behavior });
        else if (!to.includes('?')) window.scrollTo({ top: 0, behavior });
        return;
      }
      if (busy.current) return;
      busy.current = true;

      const arrive = () => {
        flushSync(() => navigate(to));
        window.scrollTo({ top: 0, behavior: 'instant' });
        if (hash) document.getElementById(hash)?.scrollIntoView({ behavior: 'instant' });
      };
      const loaded = route.load().catch(() => undefined);
      const el = root.current;

      if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        await loaded;
        arrive();
        busy.current = false;
        return;
      }

      const state = { y: -6, sag: 0 };
      const draw = (entering: boolean) => {
        const { y, sag } = state;
        const curve = `${y} Q 50 ${y + sag * 2} 0 ${y}`;
        sheet.current?.setAttribute('d', entering ? `M 0 -30 H 100 V ${curve} Z` : `M 0 130 H 100 V ${curve} Z`);
        hem.current?.setAttribute('d', `M 100 ${curve}`);
      };

      setName(route.curtain);
      el.style.visibility = 'visible';
      draw(true);
      const label = el.querySelector('[data-curtain-label]');
      await gsap
        .timeline({ onUpdate: () => draw(true) })
        .to(state, { y: 118, duration: 0.62, ease: 'power2.in' })
        .to(state, { sag: 11, duration: 0.34, ease: 'sine.out' }, 0)
        .to(state, { sag: 0, duration: 0.28, ease: 'sine.in' }, 0.34)
        .fromTo(label, { yPercent: -130 }, { yPercent: 0, duration: 0.5, ease: 'power3.out' }, 0.4);

      await loaded;
      arrive();
      await nextFrame();
      await nextFrame();

      state.y = -22;
      state.sag = 0;
      await gsap
        .timeline({ onUpdate: () => draw(false) })
        .to(label, { yPercent: 130, duration: 0.42, ease: 'power2.in' }, 0)
        .to(state, { y: 124, duration: 0.7, ease: 'power2.in' }, 0.1)
        .to(state, { sag: 10, duration: 0.4, ease: 'sine.out' }, 0.1)
        .to(state, { sag: 2, duration: 0.3, ease: 'sine.in' }, 0.5);
      el.style.visibility = 'hidden';
      busy.current = false;
    },
    [navigate, pathname],
  );

  const api = useMemo(() => ({ go }), [go]);

  return (
    <TransitionContext.Provider value={api}>
      {children}
      <div className={styles.curtain} ref={root} aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path ref={sheet} className={styles.sheet} />
          <path ref={hem} className={styles.hem} />
        </svg>
        <p className={styles.label}>
          <span data-curtain-label="">{name}</span>
        </p>
      </div>
    </TransitionContext.Provider>
  );
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string };

/** A real anchor. Plain clicks run the curtain; modified clicks behave natively. */
export function TransitionLink({ to, onClick, onPointerEnter, onFocus, children, ...rest }: LinkProps) {
  const href = useHref(to);
  const go = useTransitionNavigate();
  const preload = () => void matchRoute(to.split(/[?#]/)[0]).load().catch(() => undefined);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(to);
  };

  return (
    <a
      {...rest}
      href={href}
      onClick={handleClick}
      onPointerEnter={(e) => {
        preload();
        onPointerEnter?.(e);
      }}
      onFocus={(e) => {
        preload();
        onFocus?.(e);
      }}
    >
      {children}
    </a>
  );
}
