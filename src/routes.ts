import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { LOST, PAGES, type PageInfo, type PagePath } from '@/data/site';
import { preloadScene } from '@/scenes';

type Load = () => Promise<{ default: ComponentType }>;

export interface RouteEntry extends PageInfo {
  load: Load;
  Component: LazyExoticComponent<ComponentType>;
}

type Page = Promise<{ default: ComponentType }>;

/** The scene is the page: showing one without the other would be an empty room. */
const together = async (page: Page, scene: Promise<unknown>) => {
  await scene;
  return page;
};
/** The page can be read first. Its scene is fetched meanwhile and fades in when it arrives. */
const ahead = (page: Page, scene: Promise<unknown>) => {
  // If it fails, the canvas asks again and reports the problem where the scene should be.
  scene.catch(() => undefined);
  return page;
};

/** Every page is its own chunk. `load` doubles as the preloader for links. */
const LOADERS: Record<PagePath, Load> = {
  '/': () => ahead(import('@/pages/Home'), preloadScene.hero()),
  '/experiments': () => import('@/pages/Experiments'),
  '/experiments/gravity': () => together(import('@/pages/Gravity'), preloadScene.gravity()),
  '/experiments/collision': () => together(import('@/pages/Collision'), preloadScene.collision()),
  '/experiments/orbits': () => together(import('@/pages/Orbits'), preloadScene.orbits()),
  '/universe': () => together(import('@/pages/Universe'), preloadScene.universe()),
  '/about': () => import('@/pages/About'),
  '/contact': () => ahead(import('@/pages/Contact'), preloadScene.plumb()),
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
