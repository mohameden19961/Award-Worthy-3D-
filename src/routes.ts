import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

interface RouteEntry {
  path: string;
  title: string;
  /** Short name shown on the transition curtain. */
  curtain: string;
  load: () => Promise<{ default: ComponentType }>;
  /** The first screen needs the physics engine, so the loader waits for it. */
  physics: boolean;
  Component: LazyExoticComponent<ComponentType>;
}

const route = (path: string, title: string, curtain: string, load: RouteEntry['load'], physics = false): RouteEntry => ({
  path,
  title,
  curtain,
  load,
  physics,
  Component: lazy(load),
});

/** Every page is its own chunk. `load` doubles as the preloader for links. */
export const ROUTES: RouteEntry[] = [
  route('/', 'GRAVITY LAB. Explore the laws of another dimension', 'Gravity Lab', () => import('@/pages/Home'), true),
  route('/experiments', 'Experiments', 'Experiments', () => import('@/pages/Experiments')),
  route('/experiments/gravity', 'Gravity Field', 'Gravity Field', () => import('@/pages/Gravity'), true),
  route('/experiments/collision', 'Collision Theory', 'Collision Theory', () => import('@/pages/Collision'), true),
  route('/experiments/orbits', 'Orbital Mechanics', 'Orbital Mechanics', () => import('@/pages/Orbits'), true),
  route('/universe', 'Universe', 'Universe', () => import('@/pages/Universe')),
  route('/about', 'About', 'About', () => import('@/pages/About')),
  route('/contact', 'Contact', 'Contact', () => import('@/pages/Contact'), true),
];

export const NOT_FOUND = route('*', 'Page not found', 'Lost', () => import('@/pages/NotFound'));

export const matchRoute = (pathname: string) => {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ROUTES.find((r) => r.path === clean) ?? NOT_FOUND;
};
