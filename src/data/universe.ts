import { asset } from '@/lib/asset';
import type { PlanetLook } from '@/components/three/Planet';

const G = 6.6743e-11;
const C = 299_792_458;
const SUN = 1.989e30;
const EARTH = 5.972e24;

export type ObjectId = 'moon' | 'earth' | 'saturn' | 'jupiter' | 'sun' | 'sirius-b' | 'vela' | 'sagittarius' | 'andromeda';

export interface CelestialObject {
  id: ObjectId;
  name: string;
  kind: string;
  summary: string;
  /** The one thing worth remembering. */
  remember: string;
  /** Kilograms, and metres. Everything else on the page is worked out from these two. */
  mass: number;
  radius: number;
  massLabel: string;
  radiusLabel: string;
  away: string;
  /** What a value on this page rests on, when it is not a direct measurement. */
  caveat?: string;
  /** True when there is a surface, or a cloud top, to stand on or fall toward. */
  surface: boolean;
  /** Scene placement. Neither size nor distance is to scale. */
  position: [number, number, number];
  size: number;
  /** Camera distance when visited, in scene units. */
  stand: number;
  look?: PlanetLook;
}

/** Sorted by the pull at the surface, weakest first. The last two have no surface to measure it on. */
export const UNIVERSE: CelestialObject[] = [
  {
    id: 'moon',
    name: 'Moon',
    kind: 'Moon of Earth',
    summary: 'Twelve people have walked here, each weighing a sixth of what they weighed at home. With no air, a hammer and a feather land together.',
    remember: 'It is falling around us right now, and has been for four and a half billion years.',
    mass: 7.346e22,
    radius: 1.7374e6,
    massLabel: '0.0123 Earths',
    radiusLabel: '1,737 km',
    away: '384,400 km',
    surface: true,
    position: [-31, -3, -3],
    size: 0.62,
    stand: 2.7,
    look: { kind: 'moon', colors: ['#4d4c50', '#8f8c8a', '#cfcac2'], seed: 4, tilt: 0.1, spin: 0.03 },
  },
  {
    id: 'earth',
    name: 'Earth',
    kind: 'Rocky planet',
    summary: 'Your sense of weight was calibrated here. Every reflex you have for throwing, catching and tripping assumes 9.8 metres per second, every second.',
    remember: 'You are not feeling gravity. You are feeling the floor push back.',
    mass: EARTH,
    radius: 6.378e6,
    massLabel: '1 Earth',
    radiusLabel: '6,378 km',
    away: 'You are here',
    caveat: 'Coastlines are real, from Natural Earth. Clouds and terrain are generated.',
    surface: true,
    position: [-23.5, 4, -6],
    size: 1.25,
    stand: 5,
    look: { kind: 'terra', colors: ['#0f4a96', '#3f6440', '#a08a62'], air: '#5aa8ff', map: asset('textures/earth.webp'), seed: 1.4, tilt: 0.41, spin: 0.04 },
  },
  {
    id: 'saturn',
    name: 'Saturn',
    kind: 'Gas giant',
    summary: 'Ninety-five times Earth’s mass, yet you would weigh almost the same at its cloud tops. It is so spread out that its average density is below that of water.',
    remember: 'The rings are countless pieces of ice, every one of them in free fall.',
    mass: 5.683e26,
    radius: 6.0268e7,
    massLabel: '95 Earths',
    radiusLabel: '60,268 km',
    away: '1.4 billion km from the Sun',
    surface: true,
    position: [-15.5, -5.5, -5],
    size: 1.6,
    stand: 9,
    look: {
      kind: 'gas',
      colors: ['#a88a5e', '#dcc79a', '#f3e8cd'],
      air: '#8a7650',
      seed: 6,
      tilt: 0.46,
      spin: 0.1,
      ring: { inner: 1.28, outer: 2.3, opacity: 0.95, colors: ['#8c7a5e', '#e6d8b8'] },
    },
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    kind: 'Gas giant',
    summary: 'More than twice the mass of all the other planets put together. Its pull herds asteroids, flings comets, and shifts the Sun off centre.',
    remember: 'The Sun and Jupiter circle a point just outside the Sun’s surface.',
    mass: 1.898e27,
    radius: 7.1492e7,
    massLabel: '318 Earths',
    radiusLabel: '71,492 km',
    away: '778 million km from the Sun',
    surface: true,
    position: [-7.5, 4.2, -9],
    size: 2.3,
    stand: 9,
    look: { kind: 'gas', colors: ['#8f5a3e', '#d9b48f', '#f2e6d3'], air: '#8a6248', seed: 1, tilt: 0.06, spin: 0.12 },
  },
  {
    id: 'sun',
    name: 'Sun',
    kind: 'Yellow dwarf star',
    summary: 'A ball of hydrogen heavy enough to light itself. Gravity crushes the core until atoms fuse, and the light pushing out holds the rest up.',
    remember: 'Every second it turns four million tonnes of itself into light.',
    mass: SUN,
    radius: 6.957e8,
    massLabel: '333,000 Earths',
    radiusLabel: '695,700 km',
    away: '150 million km',
    surface: true,
    position: [2, -4, 0],
    size: 2.7,
    stand: 12.5,
  },
  {
    id: 'sirius-b',
    name: 'Sirius B',
    kind: 'White dwarf',
    summary: 'The Sun’s mass packed into something smaller than Earth. It is the cooling core of a dead star, held up by electrons that refuse to be squeezed any closer.',
    remember: 'A teaspoon of it would weigh about thirteen tonnes on Earth.',
    mass: 1.018 * SUN,
    radius: 5.634e6,
    massLabel: '1.02 Suns',
    radiusLabel: '5,634 km',
    away: '8.6 light years',
    surface: true,
    position: [10.5, 5, -6],
    size: 0.66,
    stand: 5.4,
  },
  {
    id: 'vela',
    name: 'Vela Pulsar',
    kind: 'Neutron star',
    summary: 'What was left when a giant star exploded about eleven thousand years ago. A city-sized ball of nuclear matter that sweeps a radio beam past us eleven times a second.',
    remember: 'Drop a pen from desk height and it lands at about half a percent of the speed of light.',
    mass: 1.4 * SUN,
    radius: 1.2e4,
    massLabel: 'About 1.4 Suns',
    radiusLabel: 'About 12 km',
    away: 'About 950 light years',
    caveat: 'Mass and radius are typical values for a neutron star. Neither has been measured precisely here. The spin is shown forty times slower than it is.',
    surface: true,
    position: [17, -5.5, -3],
    size: 0.42,
    stand: 6.2,
  },
  {
    id: 'sagittarius',
    name: 'Sagittarius A*',
    kind: 'Supermassive black hole',
    summary: 'The centre of our galaxy. Past its edge every path leads inward, so not even light gets out. The bright arcs above and below are the far side of the disk, bent into view.',
    remember: 'It isn’t a drain. Stars have been orbiting it safely for billions of years.',
    mass: 4.3e6 * SUN,
    radius: 1.27e10,
    massLabel: '4.3 million Suns',
    radiusLabel: '12.7 million km (horizon)',
    away: '26,700 light years',
    caveat: 'The disk is drawn far brighter and sharper than the real one, which is thin and faint.',
    surface: false,
    position: [24, 4.5, -8],
    size: 0.95,
    stand: 27,
  },
  {
    id: 'andromeda',
    name: 'Andromeda',
    kind: 'Spiral galaxy',
    summary: 'Something like a trillion stars held together by their own gravity, and by a great deal of dark matter that nobody has yet identified.',
    remember: 'It is falling toward us at 110 kilometres per second. It has a few billion years to go.',
    mass: 1.5e12 * SUN,
    radius: 7.2e20,
    massLabel: 'About 1.5 trillion Suns',
    radiusLabel: 'About 76,000 light years',
    away: '2.5 million light years',
    caveat: 'Estimates of the total mass vary by a factor of two.',
    surface: false,
    position: [32, -4.5, -12],
    size: 6.4,
    stand: 14.5,
  },
];

export const surfaceGravity = (o: CelestialObject) => (o.surface ? (G * o.mass) / o.radius ** 2 : null);

/** Metres per second. The light-speed limit is the definition of a horizon. */
export const escapeVelocity = (o: CelestialObject) => (o.id === 'andromeda' ? null : Math.min(C, Math.sqrt((2 * G * o.mass) / o.radius)));

/** Seconds to fall one metre from rest at the surface. */
export const fallOneMetre = (o: CelestialObject) => {
  const g = surfaceGravity(o);
  return g ? Math.sqrt(2 / g) : null;
};

export function formatGravity(g: number | null) {
  if (g === null) return 'No surface';
  if (g < 1000) return `${g.toFixed(g < 100 ? 2 : 0)} m/s²`;
  if (g < 1e9) return `${(g / 1e6).toFixed(1)} million m/s²`;
  return `${(g / 1e12).toFixed(1)} trillion m/s²`;
}

export function formatEscape(v: number | null) {
  if (v === null) return 'Varies with place';
  if (v >= C * 0.999) return 'Light speed';
  const km = v / 1000;
  const share = v / C;
  return `${km < 100 ? km.toFixed(1) : Math.round(km / (km > 10000 ? 1000 : 1)) * (km > 10000 ? 1000 : 1) + ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ` km/s${share > 0.01 ? ` (${Math.round(share * 100)}% of light speed)` : ''}`;
}
