import type { EnvironmentId } from '@/data/environments';
import { mulberry32 } from '@/lib/math';
import { gravityAcceleration, radiusForMass } from './forces';
import { vec } from './vec';

export interface BodySpec {
  id: number;
  mass: number;
  position: [number, number, number];
  velocity: [number, number, number];
  tint: number;
}

export type StudyId = 'free' | 'drop' | 'cluster' | 'binary';

/** kg/m³. As light as packing foam, so air resistance is visible at this scale. */
export const SPHERE_DENSITY = 5.1;
export const sphereRadius = (mass: number) => radiusForMass(mass, SPHERE_DENSITY);

export const MASS_MIN = 0.5;
export const MASS_MAX = 24;
export const VOID_SOFTENING = 0.6;
/** Most spheres the lab holds, on every device. A step with this many takes well under a tenth of a millisecond. */
export const MAX_SPHERES = 28;

export const STUDY_WORLD: Record<StudyId, EnvironmentId | null> = { free: null, drop: null, cluster: 'void', binary: 'void' };

let nextId = 1;
export const createBody = (mass: number, position: BodySpec['position'], velocity: BodySpec['velocity'] = [0, 0, 0], tint = 0): BodySpec => ({
  id: nextId++,
  mass,
  position,
  velocity,
  tint,
});

/** Starting bodies for a study. Seeded, so every reset replays the same experiment. */
export function buildStudy(study: StudyId, world: EnvironmentId, G: number): BodySpec[] {
  const random = mulberry32(study === 'cluster' ? 5 : 21);
  if (study === 'drop') {
    return [1, 5, 20].map((mass, i) => createBody(mass, [(i - 1) * 2.9, 9 + sphereRadius(mass), 0], [0, 0, 0], i));
  }
  if (study === 'binary') {
    const m = 14;
    const d = 5.2;
    const a = gravityAcceleration(vec(d / 2), vec(-d / 2), G * m, VOID_SOFTENING);
    const v = Math.sqrt(Math.abs(a.x) * (d / 2));
    const far = 8.4;
    const vFar = Math.sqrt((G * m * 2) / far);
    return [
      createBody(m, [d / 2, 0, 0], [0, 0, v], 1),
      createBody(m, [-d / 2, 0, 0], [0, 0, -v], 2),
      createBody(0.5, [0, 0, far], [vFar, 0.4, 0], 0),
    ];
  }
  if (study === 'cluster' || world === 'void') {
    return Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2 + random() * 0.4;
      const r = 3.4 + random() * 3.6;
      const spin = 1.5;
      return createBody(
        0.8 + random() ** 2 * 7,
        [Math.cos(angle) * r, (random() - 0.5) * 3.4, Math.sin(angle) * r],
        [-Math.sin(angle) * spin, 0, Math.cos(angle) * spin],
        i,
      );
    });
  }
  return Array.from({ length: 8 }, (_, i) => {
    const angle = i * 2.4;
    const r = 0.7 + i * 0.42;
    return createBody(0.7 + random() ** 2 * 13, [Math.cos(angle) * r, 3.4 + i * 1.15, Math.sin(angle) * r * 0.7], [0, 0, 0], i);
  });
}
