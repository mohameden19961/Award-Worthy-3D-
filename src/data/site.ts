/**
 * Every page of the site, once. The router, the curtain, document titles, the static HTML
 * heads and the sitemap written at build time all read from here.
 */
export interface PageInfo {
  path: string;
  title: string;
  /** Short name shown on the transition curtain. */
  curtain: string;
  /** For search results and link previews. Fifty to 160 characters. */
  description: string;
  /** A laboratory. Nothing works before the physics engine does, so the loader waits for it. */
  physics?: boolean;
  /**
   * Source files the page cannot be shown without. The static HTML asks for what they become
   * at once, instead of finding out one download after the other.
   */
  needs: readonly string[];
}

const CANVAS = 'src/components/three/SceneCanvas.tsx';
const lab = (page: string, scene: string) => [`src/pages/${page}.tsx`, `src/scenes/${scene}.tsx`, CANVAS];

/** Where the site lives. Link previews and search engines need full addresses. */
export const SITE_URL = 'https://gravity-lab-swart.vercel.app';
export const SITE_NAME = 'GRAVITY LAB';
export const TAGLINE = 'Explore the laws of another dimension';

export const PAGES = [
  {
    path: '/',
    title: `${SITE_NAME}. ${TAGLINE}`,
    curtain: 'Gravity Lab',
    description: 'An interactive 3D physics laboratory in your browser. Throw objects, bend gravity, launch planets and watch the laws of motion answer back in real time.',
    needs: ['src/pages/Home.tsx'],
  },
  {
    path: '/experiments',
    title: 'Experiments',
    curtain: 'Experiments',
    description: 'Three physics laboratories and ten ready-made studies, from Galileo’s drop to escape velocity. Change a number and the room obeys it.',
    needs: ['src/pages/Experiments.tsx'],
  },
  {
    path: '/experiments/gravity',
    title: 'Gravity Field',
    curtain: 'Gravity Field',
    description: 'Drop spheres on Earth, the Moon, Mars and Jupiter, then take the ground away and let them pull on each other. Does heavier mean faster?',
    physics: true,
    needs: lab('Gravity', 'GravityLabScene'),
  },
  {
    path: '/experiments/collision',
    title: 'Collision Theory',
    curtain: 'Collision Theory',
    description: 'Launch a steel ball into a rack, a tower or a Newton’s cradle, set the bounce and the friction, and follow every joule on a live chart.',
    physics: true,
    needs: lab('Collision', 'CollisionLabScene'),
  },
  {
    path: '/experiments/orbits',
    title: 'Orbital Mechanics',
    curtain: 'Orbital Mechanics',
    description: 'Five planets around a star, moved by Newton’s law. Change their speed, launch probes, and find the line between falling in and never coming back.',
    physics: true,
    needs: lab('Orbits', 'OrbitsLabScene'),
  },
  {
    path: '/universe',
    title: 'Universe',
    curtain: 'Universe',
    description: 'Nine celestial objects in order of their pull, from the Moon to a pulsar and a black hole. Compare gravity, escape speed and a one metre fall.',
    needs: lab('Universe', 'UniverseScene'),
  },
  {
    path: '/about',
    title: 'About',
    curtain: 'About',
    description: 'Why Gravity Lab exists, how its simulations work, and where they stop being true. Physics explained by things that move.',
    needs: ['src/pages/About.tsx'],
  },
  {
    path: '/contact',
    title: 'Contact',
    curtain: 'Contact',
    description: 'Send Gravity Lab a question, a bug or an experiment you would like to see. The form is a demonstration and sends nothing.',
    needs: ['src/pages/Contact.tsx'],
  },
] as const satisfies readonly PageInfo[];

export type PagePath = (typeof PAGES)[number]['path'];

export const LOST: PageInfo = {
  path: '*',
  title: 'Page not found',
  curtain: 'Lost',
  description: 'This address leads nowhere. The laboratories are still open.',
  needs: ['src/pages/NotFound.tsx'],
};

/** What the browser tab and a search result show. */
export const documentTitle = ({ path, title }: PageInfo) => (path === '/' ? title : `${title} · ${SITE_NAME}`);

/** The one address a page should be known by. Settings of an experiment are not separate pages. */
export const canonical = (path: string) => (path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`);
