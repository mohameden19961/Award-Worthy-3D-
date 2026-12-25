import { lazy } from 'react';

/**
 * Every scene, loaded on demand. Pages import from here, never from the scene files, or
 * Three.js would end up in the page's own chunk and hold back its text.
 */
const hero = () => import('./HeroScene');
const showcase = () => import('./ShowcaseScene');
const featured = () => import('./FeaturedScenes');
const gravity = () => import('./GravityLabScene');
const collision = () => import('./CollisionLabScene');
const orbits = () => import('./OrbitsLabScene');
const universe = () => import('./UniverseScene');
const plumb = () => import('./PlumbScene');
const canvas = () => import('@/components/three/SceneCanvas');

export const HeroScene = lazy(async () => ({ default: (await hero()).HeroScene }));
export const ShowcaseScene = lazy(async () => ({ default: (await showcase()).ShowcaseScene }));
export const GravityPreviewScene = lazy(async () => ({ default: (await featured()).GravityPreviewScene }));
export const CollisionPreviewScene = lazy(async () => ({ default: (await featured()).CollisionPreviewScene }));
export const OrbitsPreviewScene = lazy(async () => ({ default: (await featured()).OrbitsPreviewScene }));
export const GravityLabScene = lazy(async () => ({ default: (await gravity()).GravityLabScene }));
export const CollisionLabScene = lazy(async () => ({ default: (await collision()).CollisionLabScene }));
export const OrbitsLabScene = lazy(async () => ({ default: (await orbits()).OrbitsLabScene }));
export const UniverseScene = lazy(async () => ({ default: (await universe()).UniverseScene }));
export const PlumbScene = lazy(async () => ({ default: (await plumb()).PlumbScene }));

/** Fetches a page's first scene ahead of time. */
export const preloadScene = {
  hero: () => Promise.all([canvas(), hero()]),
  gravity: () => Promise.all([canvas(), gravity()]),
  collision: () => Promise.all([canvas(), collision()]),
  orbits: () => Promise.all([canvas(), orbits()]),
  universe: () => Promise.all([canvas(), universe()]),
  plumb: () => Promise.all([canvas(), plumb()]),
};
