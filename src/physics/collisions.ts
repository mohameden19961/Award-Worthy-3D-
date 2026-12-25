export interface CollisionInput {
  m1: number;
  m2: number;
  v1: number;
  v2: number;
  /** Coefficient of restitution, 0 (they stick) to 1 (nothing is lost). */
  e: number;
}

/**
 * Head-on collision along one axis. Momentum is always conserved; kinetic energy
 * only when e = 1.
 */
export function collide1D({ m1, m2, v1, v2, e }: CollisionInput) {
  const total = m1 + m2;
  const p = m1 * v1 + m2 * v2;
  const after1 = (p + m2 * e * (v2 - v1)) / total;
  const after2 = (p + m1 * e * (v1 - v2)) / total;
  const before = 0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2;
  const after = 0.5 * m1 * after1 * after1 + 0.5 * m2 * after2 * after2;
  return { v1: after1, v2: after2, momentum: p, energyBefore: before, energyAfter: after, lost: Math.max(0, before - after) };
}

/** Peak heights of a ball dropped from `height`, one entry per bounce. */
export const bounceHeights = (height: number, e: number, count: number) =>
  Array.from({ length: count }, (_, n) => height * Math.pow(e, 2 * n));
