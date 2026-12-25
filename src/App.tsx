import { MotionConfig } from 'framer-motion';
import { Suspense, useEffect, useRef, useState, type MouseEvent } from 'react';
import { BrowserRouter, HashRouter, Route, Routes, useLocation } from 'react-router';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { TransitionProvider } from '@/components/layout/PageTransition';
import { PageErrorBoundary } from '@/components/ui/ErrorBoundary';
import { GraphicsNotice } from '@/components/ui/GraphicsNotice';
import { LoadingScreen, PageLoading } from '@/components/ui/LoadingScreen';
import { documentTitle } from '@/data/site';
import { preloadRapier } from '@/physics/rapier';
import { matchRoute, NOT_FOUND, ROUTES } from '@/routes';
import { useApp } from '@/store/app';

const loadFonts = () =>
  Promise.all([document.fonts.load("600 40px 'Anybody Variable'"), document.fonts.load("500 16px 'Hanken Grotesk Variable'")]);

/** Hash URLs work on hosts that cannot rewrite unknown paths to index.html. */
const Router = import.meta.env.VITE_ROUTER === 'hash' ? HashRouter : BrowserRouter;

function Pages() {
  const { pathname } = useLocation();
  const [announcement, setAnnouncement] = useState('');
  const first = useRef(true);
  const main = useRef<HTMLElement>(null);
  const route = matchRoute(pathname);
  const menuOpen = useApp((s) => s.menuOpen);

  useEffect(() => {
    document.title = documentTitle(route);
    if (first.current) {
      first.current = false;
      return;
    }
    setAnnouncement(`${route.title} page`);
    main.current?.focus({ preventScroll: true });
  }, [route]);

  return (
    <>
      <p className="sr-only" role="status">
        {announcement}
      </p>
      <main id="main" ref={main} tabIndex={-1} inert={menuOpen}>
        <PageErrorBoundary resetKey={pathname}>
          <Suspense fallback={<PageLoading />}>
            <Routes>
              {ROUTES.map(({ path, Component }) => (
                <Route key={path} path={path} element={<Component />} />
              ))}
              <Route path="*" element={<NOT_FOUND.Component />} />
            </Routes>
          </Suspense>
        </PageErrorBoundary>
      </main>
    </>
  );
}

const skip = (event: MouseEvent) => {
  event.preventDefault();
  document.getElementById('main')?.focus();
};

function Shell() {
  const { pathname } = useLocation();
  const [first] = useState(() => matchRoute(pathname));
  const [tasks] = useState(() => [loadFonts, first.load, ...(first.physics ? [preloadRapier] : [])]);
  const ready = useApp((s) => s.ready);

  // Pages that open without the engine fetch it once they are idle, so the labs start at once.
  useEffect(() => {
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!ready || saving) return;
    const id = window.setTimeout(() => void preloadRapier().catch(() => undefined), 1500);
    return () => window.clearTimeout(id);
  }, [ready]);

  return (
    <TransitionProvider>
      <LoadingScreen tasks={tasks} note={first.physics ? 'Calibrating the physics engine' : 'Setting the type'} />
      {/* Nothing behind the loading screen can be reached until it leaves. */}
      <div inert={!ready}>
        <a href="#main" className="skip-link" onClick={skip}>
          Skip to content
        </a>
        <Header />
        <Pages />
        <Footer />
        <GraphicsNotice />
      </div>
    </TransitionProvider>
  );
}

export function App() {
  const calm = useApp((s) => s.calm);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-calm', calm);
  }, [calm]);
  return (
    <MotionConfig reducedMotion={calm ? 'always' : 'user'}>
      <Router>
        <Shell />
      </Router>
    </MotionConfig>
  );
}
