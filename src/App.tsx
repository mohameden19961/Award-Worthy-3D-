import { MotionConfig } from 'framer-motion';
import { Suspense, useEffect, useRef, useState } from 'react';
import { BrowserRouter, HashRouter, Route, Routes, useLocation } from 'react-router';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { TransitionProvider } from '@/components/layout/PageTransition';
import { PageErrorBoundary } from '@/components/ui/ErrorBoundary';
import { GraphicsNotice } from '@/components/ui/GraphicsNotice';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { preloadRapier } from '@/physics/rapier';
import { matchRoute, NOT_FOUND, ROUTES } from '@/routes';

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

  useEffect(() => {
    document.title = route.path === '/' ? route.title : `${route.title} · GRAVITY LAB`;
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
      <main id="main" ref={main} tabIndex={-1}>
        <PageErrorBoundary resetKey={pathname}>
          <Suspense fallback={<div style={{ minHeight: '100svh' }} />}>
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

function Shell() {
  const { pathname } = useLocation();
  const [tasks] = useState(() => [loadFonts, () => matchRoute(pathname).load(), preloadRapier]);
  return (
    <TransitionProvider>
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to content
      </a>
      <LoadingScreen tasks={tasks} />
      <Header />
      <Pages />
      <Footer />
      <GraphicsNotice />
    </TransitionProvider>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Router>
        <Shell />
      </Router>
    </MotionConfig>
  );
}
