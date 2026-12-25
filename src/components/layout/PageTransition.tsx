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
import { lessMotion } from '@/hooks/useMediaQuery';

interface TransitionApi {
  go: (to: string) => void;
}

const TransitionContext = createContext<TransitionApi>({ go: () => {} });
export const useTransitionNavigate = () => useContext(TransitionContext).go;

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const pathOf = (to: string | null) => (to ?? '').split(/[?#]/)[0];

/** The animation library is only needed for the curtain, so it stays out of the first download. */
const loadCurtain = () => import('./curtain');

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
        const curtain = el !== null && !lessMotion() ? await loadCurtain().catch(() => null) : null;
        setName(matchRoute(pathOf(wanted.current)).curtain);
        if (el && curtain) await curtain.cover(el, sheet.current, hem.current);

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
        if (el && curtain) {
          await nextFrame();
          await nextFrame();
          await curtain.reveal(el, sheet.current, hem.current);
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
      const behavior = lessMotion() ? 'instant' : 'smooth';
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
  const preload = () => {
    matchRoute(pathOf(to)).load().catch(() => undefined);
    if (!lessMotion()) loadCurtain().catch(() => undefined);
  };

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
