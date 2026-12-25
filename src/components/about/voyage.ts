import { damp } from '@/lib/math';

/**
 * The motion behind Galileo's ship, in metres and seconds, apart from its drawing so that it can be
 * tested. Everything on screen follows from this state, and nothing in it may jump: not on an
 * answer, not at the landing, not when the point of view changes, not on a new try.
 */

const G = 9.81;
export const MAST = 18;
export const SPEED = 6;
/** Between the answer and the release. The camera uses it to come to rest, as if stepping ashore. */
export const HOLD = 0.7;
export const FALL = Math.sqrt((2 * MAST) / G);
export const LANDING = HOLD + FALL;
/** Time between two exposures of the falling ball. */
export const FLASH = 0.16;
/** Speed kept in a bounce. A heavy ball on a wooden deck barely hops. */
const BOUNCE = 0.18;
/**
 * From the landing on, time runs out for the ship within a moment, and the picture becomes a
 * photograph: the curve still ends at the ball. The ball finishes its hop meanwhile.
 */
const EASE = 0.25;
export const END = LANDING + EASE;
/** How long the ball takes to be carried up the mast again. Shorter than HOLD, so it is there in time. */
const CLIMB = 0.6;
const FADE = 0.35;
/** Walking from the shore to the deck, or back. */
const WALK = 0.9;
/** How firmly the camera catches up with the ship for a new try. */
const CATCH = 6;
const TILT = 0.012;

export interface Voyage {
  /** Whether an answer was given, and the time since then. */
  asked: boolean;
  t: number;
  /** Time since the ball touched the deck. */
  hop: number;
  /** Runs always, for waves and pennant. */
  time: number;
  /** Distance sailed, and where it stood at the answer. */
  ship: number;
  start: number;
  pace: number;
  /** How far the ship still is from its usual place in the picture after a new try, and how fast that changes. */
  behind: number;
  closing: number;
  /** Scenery that passes only for someone aboard. */
  drift: number;
  /** The walk between the two points of view, and the view itself: 0 from the shore, 1 from the deck. */
  walk: number;
  deck: number;
  tilt: number;
  /** 0 on the deck, 1 back at the top. */
  climb: number;
  /** Visibility of the exposures, and the moment the last series ended. */
  trail: number;
  trailEnd: number;
}

export const setSail = (): Voyage => ({ asked: false, t: 0, hop: 0, time: 0, ship: 0, start: 0, pace: SPEED, behind: 0, closing: 0, drift: 0, walk: 0, deck: 0, tilt: TILT, climb: 1, trail: 0, trailEnd: 0 });

const smooth = (x: number) => x * x * (3 - 2 * x);

/** Height of the ball above the deck: held, falling, then one small hop and a smaller one. */
export function height(t: number, hopping = 0) {
  const since = t - HOLD;
  if (since <= 0) return MAST;
  if (since < FALL) return MAST - (G * since * since) / 2;
  let rest = hopping;
  for (let v = BOUNCE * G * FALL; v > 0.1; v *= BOUNCE) {
    const hop = (2 * v) / G;
    if (rest < hop) return v * rest - (G * rest * rest) / 2;
    rest -= hop;
  }
  return 0;
}

/** How far the ship has moved across the picture, while the camera that sailed along comes to rest. */
export const lead = (t: number) => (t < HOLD ? (SPEED * t * t) / (2 * HOLD) : SPEED * (t - HOLD / 2));

export function answer(s: Voyage) {
  Object.assign(s, { asked: true, t: 0, hop: 0, start: s.ship, trail: 1, trailEnd: 0 });
}

export function tryAgain(s: Voyage) {
  Object.assign(s, { asked: false, behind: s.behind + lead(s.t), closing: s.closing + s.pace, t: 0, climb: 0 });
}

/** Moves everything on by `dt`. `aboard` is where the visitor wants to watch from. */
export function sail(s: Voyage, dt: number, aboard: boolean) {
  s.time += dt;
  if (s.asked) {
    const rest = END - s.t;
    const rate = Math.min(1, rest / EASE);
    if (s.t >= LANDING) s.hop += dt;
    s.t = rest < 0.0005 ? END : Math.min(END, s.t + dt * rate);
    s.trailEnd = s.t;
    s.pace = SPEED * rate;
    s.ship = s.start + SPEED * s.t;
  } else {
    s.pace = damp(s.pace, SPEED, 5, dt);
    s.ship += s.pace * dt;
    s.trail = Math.max(0, s.trail - dt / FADE);
  }
  // A critically damped spring: it sets off gently and arrives without overshooting.
  const pull = s.closing + CATCH * s.behind;
  const left = Math.exp(-CATCH * dt);
  s.behind = (s.behind + pull * dt) * left;
  s.closing = (s.closing - CATCH * pull * dt) * left;
  s.climb = Math.min(1, s.climb + dt / CLIMB);
  s.walk = Math.min(1, Math.max(0, s.walk + (aboard ? dt : -dt) / WALK));
  s.deck = smooth(s.walk);
  s.drift += (SPEED - s.pace) * s.deck * dt;
  // The mast stands upright for the drop, so that the ball leaves exactly from its top.
  s.tilt = damp(s.tilt, s.asked && s.t < END ? 0 : TILT, 6, dt);
}

/** The finished picture at once, for people who asked for less motion. */
export function finish(s: Voyage, aboard: boolean) {
  if (s.asked) Object.assign(s, { t: END, hop: 9, trailEnd: END, ship: s.start + SPEED * END });
  Object.assign(s, { behind: 0, closing: 0, climb: 1, walk: aboard ? 1 : 0, deck: aboard ? 1 : 0, tilt: 0, trail: s.asked ? 1 : 0 });
}

/** What the picture needs: the camera, and the ball's height above the deck. */
export function look(s: Voyage) {
  const across = s.behind + (s.asked ? lead(s.t) : 0);
  return {
    camera: s.ship - across * (1 - s.deck),
    ball: s.asked && s.t >= HOLD ? height(s.t, s.hop) : MAST * smooth(s.climb),
    lean: s.tilt * Math.sin(s.time * 0.96),
  };
}

/** Exposures so far: when each was taken and where it hangs. From the deck, the ship's own motion drops out. */
export function exposures(s: Voyage) {
  const list: Array<{ at: number; x: number; y: number }> = [];
  if (s.trail <= 0) return list;
  for (let at = HOLD; at < Math.min(s.trailEnd, LANDING); at += FLASH) {
    const world = s.start + SPEED * at;
    list.push({ at, x: world + (s.ship - world) * s.deck, y: height(at) });
  }
  return list;
}
