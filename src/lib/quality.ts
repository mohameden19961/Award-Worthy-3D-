/**
 * Device capability detection and picture quality.
 *
 * The site ships one set of scenes and four budgets. A tier decides resolution, shadows,
 * post-processing, mesh detail and particle counts. It never removes a feature and never
 * changes the physics. Append ?quality=low|medium|high|ultra to any URL to pin one.
 */
export const TIERS = ['low', 'medium', 'high', 'ultra'] as const;
export type Tier = (typeof TIERS)[number];
/** What a visitor can ask for. 'auto' starts from the device and follows the measured frame rate. */
export type Choice = 'auto' | Tier;

export interface QualityBudget {
  dpr: [number, number];
  /** Side of the shadow map, in texels. */
  shadowMap: number;
  post: boolean;
  msaa: number;
  /** Multiplier on particle counts. */
  particles: number;
  /** Segments around the hero sphere, whose surface is displaced per vertex. */
  heroSegments: number;
  /** Segments around and along an ordinary polished sphere. */
  sphere: [around: number, along: number];
  /** Ray steps when tracing light around the black hole. */
  raySteps: number;
}

export const BUDGETS: Record<Tier, QualityBudget> = {
  ultra: { dpr: [1, 2], shadowMap: 2048, post: true, msaa: 8, particles: 1, heroSegments: 160, sphere: [72, 48], raySteps: 140 },
  high: { dpr: [1, 1.75], shadowMap: 2048, post: true, msaa: 4, particles: 1, heroSegments: 128, sphere: [56, 36], raySteps: 110 },
  medium: { dpr: [1, 1.5], shadowMap: 1024, post: true, msaa: 2, particles: 0.6, heroSegments: 96, sphere: [40, 28], raySteps: 80 },
  low: { dpr: [0.8, 1.25], shadowMap: 512, post: false, msaa: 0, particles: 0.3, heroSegments: 64, sphere: [32, 20], raySteps: 48 },
};

export const isTier = (value: unknown): value is Tier => TIERS.includes(value as Tier);
export const isChoice = (value: unknown): value is Choice => value === 'auto' || isTier(value);

/** What the browser says about the machine. Everything here can be missing or wrong. */
export interface DeviceFacts {
  renderer: string;
  cores: number;
  /** Gigabytes. Only Chromium reports it. */
  memory: number;
  touch: boolean;
  /** Shorter side of the window, in CSS pixels. */
  side: number;
}

export interface Rating {
  /** Where automatic quality starts. */
  start: Tier;
  /** The highest tier automatic quality may climb to. */
  ceiling: Tier;
  /** Drawn by the processor instead of a graphics chip. */
  software: boolean;
}

/**
 * A first guess, corrected later by measuring. It errs low on small machines, where a slow
 * first impression costs more than a slightly plainer picture, and leaves room to climb.
 */
export function rateDevice({ renderer, cores, memory, touch, side }: DeviceFacts): Rating {
  const software = /swiftshader|llvmpipe|software|basic render/i.test(renderer);
  if (software) return { start: 'low', ceiling: 'low', software };

  let start: Tier = 'high';
  if (touch || cores <= 4 || memory <= 4 || /intel.*(hd|uhd) graphics/i.test(renderer)) start = 'medium';
  if (cores <= 2 || memory <= 2 || (touch && side < 700 && (cores <= 6 || memory <= 4))) start = 'low';
  return { start, ceiling: touch ? 'high' : 'ultra', software };
}

export type DeviceProfile = Rating & { webgl: boolean };

export function profileDevice(): DeviceProfile {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return { webgl: false, start: 'low', ceiling: 'low', software: false };

  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();

  return {
    webgl: true,
    ...rateDevice({
      renderer,
      cores: navigator.hardwareConcurrency ?? 4,
      memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8,
      touch: window.matchMedia('(pointer: coarse)').matches,
      side: Math.min(window.innerWidth, window.innerHeight),
    }),
  };
}

/** The tier pinned by the address, for measurements and bug reports. */
export function requestedTier(search: string): Tier | null {
  const value = new URLSearchParams(search).get('quality');
  return isTier(value) ? value : null;
}
