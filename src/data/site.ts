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
  /** The first screen needs the physics engine, so the loader waits for it. */
  physics?: boolean;
}

export const SITE_NAME = 'GRAVITY LAB';
export const TAGLINE = 'Explore the laws of another dimension';

export const PAGES = [
  {
    path: '/',
    title: `${SITE_NAME}. ${TAGLINE}`,
    curtain: 'Gravity Lab',
    description: 'An interactive 3D physics laboratory in your browser. Throw objects, bend gravity, launch planets and watch the laws of motion answer back in real time.',
    physics: true,
  },
  {
    path: '/experiments',
    title: 'Experiments',
    curtain: 'Experiments',
    description: 'Three physics laboratories and ten ready-made studies, from Galileo’s drop to escape velocity. Change a number and the room obeys it.',
  },
  {
    path: '/experiments/gravity',
    title: 'Gravity Field',
    curtain: 'Gravity Field',
    description: 'Drop spheres on Earth, the Moon, Mars and Jupiter, then take the ground away and let them pull on each other. Does heavier mean faster?',
    physics: true,
  },
  {
    path: '/experiments/collision',
    title: 'Collision Theory',
    curtain: 'Collision Theory',
    description: 'Launch a steel ball into a rack, a tower or a Newton’s cradle, set the bounce and the friction, and follow every joule on a live chart.',
    physics: true,
  },
  {
    path: '/experiments/orbits',
    title: 'Orbital Mechanics',
    curtain: 'Orbital Mechanics',
    description: 'Five planets around a star, moved by Newton’s law. Change their speed, launch probes, and find the line between falling in and never coming back.',
    physics: true,
  },
  {
    path: '/universe',
    title: 'Universe',
    curtain: 'Universe',
    description: 'Nine celestial objects in order of their pull, from the Moon to a pulsar and a black hole. Compare gravity, escape speed and a one metre fall.',
  },
  {
    path: '/about',
    title: 'About',
    curtain: 'About',
    description: 'Why Gravity Lab exists, how its simulations work, and where they stop being true. Physics explained by things that move.',
  },
  {
    path: '/contact',
    title: 'Contact',
    curtain: 'Contact',
    description: 'Send Gravity Lab a question, a bug or an experiment you would like to see. The form is a demonstration and sends nothing.',
    physics: true,
  },
] as const satisfies readonly PageInfo[];

export type PagePath = (typeof PAGES)[number]['path'];

export const LOST: PageInfo = {
  path: '*',
  title: 'Page not found',
  curtain: 'Lost',
  description: 'This address leads nowhere. The laboratories are still open.',
};

/** What the browser tab and a search result show. */
export const documentTitle = ({ path, title }: PageInfo) => (path === '/' ? title : `${title} · ${SITE_NAME}`);
