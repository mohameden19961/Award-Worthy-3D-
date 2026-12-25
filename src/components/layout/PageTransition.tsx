import { gsap } from 'gsap';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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
const pathOf = (to: string | null) => (to ?? '').split(/[?#]/)[0];
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Shape = SVGPathElement | null;

/** Draws the sheet with its lower edge at `y`, sagging by `sag`, in per cent of the window. */
function drawSheet(sheet: Shape, hem: Shape, y: number, sag: number, entering: boolean) {
  const curve = `${y} Q 50 ${y + sag * 2} 0 ${y}`;
  sheet?.setAttribute('d', entering ? `M 0 -30 H 100 V ${curve} Z` : `M 0 130 H 100 V ${curve} Z`);
  hem?.setAttribute('d', `M 100 ${curve}`);
}

/** The sheet falls over the page. */
async function cover(el: HTMLElement, sheet: Shape, hem: Shape) {
  const state = { y: -6, sag: 0 };
  const label = el.querySelector('[data-curtain-label]');
  el.style.visibility = 'visible';
  drawSheet(sheet, hem, state.y, state.sag, true);
  await gsap
    .timeline({ onUpdate: () => drawSheet(sheet, hem, state.y, state.sag, true) })
    .to(state, { y: 118, duration: 0.62, ease: 'power2.in' })
    .to(state, { sag: 11, duration: 0.34, ease: 'sine.out' }, 0)
    .to(state, { sag: 0, duration: 0.28, ease: 'sine.in' }, 0.34)
    .fromTo(label, { yPercent: -130 }, { yPercent: 0, duration: 0.5, ease: 'power3.out' }, 0.4);
}

/** It keeps falling, out of the bottom. */
async function reveal(el: HTMLElement, sheet: Shape, hem: Shape) {
  const state = { y: -22, sag: 0 };
  await gsap
    .timeline({ onUpdate: () => drawSheet(sheet, hem, state.y, state.sag, false) })
    .to(el.querySelector('[data-curtain-label]'), { yPercent: 130, duration: 0.42, ease: 'power2.in' }, 0)
    .to(state, { y: 124, duration: 0.7, ease: 'power2.in' }, 0.1)
    .to(state, { sag: 10, duration: 0.4, ease: 'sine.out' }, 0.1)
    .to(state, { sag: 2, duration: 0.3, ease: 'sine.in' }, 0.5);
}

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
  const here = useRef(pathname);
  useEffect(() => {
    here.current = pathname;
  }, [pathname]);
  /** Where the visitor wants to be. A click during a transition replaces it, so the last one wins. */
  const wanted = useRef<string | null>(null);
  const busy = useRef(false);

  const run = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const el = root.current;
    try {
      while (wanted.current !== null) {
        const animate = el !== null && !prefersReducedMotion();
        setName(matchRoute(pathOf(wanted.current)).curtain);
        if (animate) await cover(el, sheet.current, hem.current);

        // Keep loading until the destination stops changing.
        let to: string;
        do {
          to = wanted.current;
          const route = matchRoute(pathOf(to));
          setName(route.curtain);
          // A page that fails to load still becomes the page, so its error screen can explain.
          await route.load().catch(() => undefined);
        } while (wanted.current !== to);
        wanted.current = null;

        // Changing one's mind back to the page underneath should not add to the history.
        flushSync(() => navigate(to, { replace: pathOf(to) === here.current }));
        const hash = to.split('#')[1];
        window.scrollTo({ top: 0, behavior: 'instant' });
        if (hash) document.getElementById(hash)?.scrollIntoView({ behavior: 'instant' });
        if (animate) {
          await nextFrame();
          await nextFrame();
          await reveal(el, sheet.current, hem.current);
        }
      }
    } finally {
      busy.current = false;
      wanted.current = null;
      if (el) el.style.visibility = 'hidden';
    }
  }, [navigate]);

  const go = useCallback(
    (to: string) => {
      const target = pathOf(to) || here.current;
      if (busy.current || target !== here.current) {
        wanted.current = to;
        void run();
        return;
      }
      const hash = to.split('#')[1];
      const behavior = prefersReducedMotion() ? 'instant' : 'smooth';
      flushSync(() => navigate(to));
      if (hash) document.getElementById(hash)?.scrollIntoView({ behavior });
      else if (!to.includes('?')) window.scrollTo({ top: 0, behavior });
    },
    [navigate, run],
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
  const preload = () => void matchRoute(pathOf(to)).load().catch(() => undefined);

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
