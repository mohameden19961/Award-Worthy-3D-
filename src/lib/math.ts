export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number) => clamp((v - a) / (b - a), 0, 1);

/** Frame-rate independent exponential smoothing. `rate` is roughly 1 / seconds. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));

export const TAU = Math.PI * 2;

/** The multiple of `step` nearest to `v`, without the noise binary fractions leave behind. */
export const snap = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(6));

/** One press of an arrow key on a slider: about a hundredth of the range, or the finest step. */
export const keyStep = (min: number, max: number, step: number) => Math.max(step, snap((max - min) / 100, step));

/** Small seeded generator, so every reset of a scene starts identically. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
