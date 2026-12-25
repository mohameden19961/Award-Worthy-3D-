/**
 * Device capability detection.
 *
 * The site ships one set of scenes and three budgets. The tier picks resolution,
 * shadows, post-processing and particle counts; it never removes a feature.
 * Append ?quality=low|medium|high to any URL to override it.
 */
export type Tier = 'low' | 'medium' | 'high';

export interface QualityBudget {
  dpr: [number, number];
  shadows: boolean;
  shadowMap: number;
  post: boolean;
  msaa: number;
  /** Multiplier on particle counts. */
  particles: number;
  /** Segments for the hero sphere. */
  segments: number;
  /** Physics sub-steps per second in the labs. */
  physicsHz: number;
  /** Ray steps when tracing light around the black hole. */
  raySteps: number;
  /** Most bodies a lab lets you add. */
  maxBodies: number;
}

export const BUDGETS: Record<Tier, QualityBudget> = {
  high: { dpr: [1, 1.75], shadows: true, shadowMap: 2048, post: true, msaa: 4, particles: 1, segments: 192, physicsHz: 240, raySteps: 110, maxBodies: 28 },
  medium: { dpr: [1, 1.5], shadows: true, shadowMap: 1024, post: true, msaa: 2, particles: 0.6, segments: 128, physicsHz: 120, raySteps: 80, maxBodies: 22 },
  low: { dpr: [0.8, 1.25], shadows: true, shadowMap: 512, post: false, msaa: 0, particles: 0.3, segments: 80, physicsHz: 120, raySteps: 48, maxBodies: 14 },
};

export interface DeviceProfile {
  webgl: boolean;
  tier: Tier;
  software: boolean;
}

const requested = () => {
  const value = new URLSearchParams(window.location.search).get('quality');
  return value === 'low' || value === 'medium' || value === 'high' ? value : null;
};

/** True when the URL pins a tier, which also switches automatic step-down off. */
export const qualityLocked = requested() !== null;

export function profileDevice(): DeviceProfile {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2');
  if (!gl) return { webgl: false, tier: 'low', software: false };

  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();

  const software = /swiftshader|llvmpipe|software|basic render/i.test(renderer);
  const override = requested();
  if (override) return { webgl: true, tier: override, software };

  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;

  let tier: Tier = 'high';
  if (touch || cores <= 4 || memory <= 4 || /intel.*(hd|uhd) graphics/i.test(renderer)) tier = 'medium';
  if (software || cores <= 2 || memory <= 2 || (touch && small && (cores <= 6 || memory <= 4))) tier = 'low';
  return { webgl: true, tier, software };
}
