import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { LOST, PAGES, type PageInfo, type PagePath } from '@/data/site';

type Load = () => Promise<{ default: ComponentType }>;

export interface RouteEntry extends PageInfo {
  load: Load;
  Component: LazyExoticComponent<ComponentType>;
}

/** Every page is its own chunk. `load` doubles as the preloader for links. */
const LOADERS: Record<PagePath, Load> = {
  '/': () => import('@/pages/Home'),
  '/experiments': () => import('@/pages/Experiments'),
  '/experiments/gravity': () => import('@/pages/Gravity'),
  '/experiments/collision': () => import('@/pages/Collision'),
  '/experiments/orbits': () => import('@/pages/Orbits'),
  '/universe': () => import('@/pages/Universe'),
  '/about': () => import('@/pages/About'),
  '/contact': () => import('@/pages/Contact'),
};

const entry = (page: PageInfo, load: Load): RouteEntry => ({ ...page, load, Component: lazy(load) });

export const ROUTES: RouteEntry[] = PAGES.map((page) => entry(page, LOADERS[page.path]));
export const NOT_FOUND = entry(LOST, () => import('@/pages/NotFound'));

export const matchRoute = (pathname: string) => {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ROUTES.find((r) => r.path === clean) ?? NOT_FOUND;
};

/** Whether a navigation item stands for the current page or one of its parents. */
export const isActive = (to: string, pathname: string) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`));
