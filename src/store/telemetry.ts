import { create } from 'zustand';

/**
 * Numbers measured inside a simulation and shown outside it. Scenes publish here a few
 * times a second, so only the readouts re-render, never the 3D tree.
 */
export interface GravityTelemetry {
  fastest: number;
  kinetic: number;
  /** Seconds from release to first contact with the ground, by mass. */
  landings: Array<{ mass: number; time: number }>;
  selected: { speed: number; height: number } | null;
}

export const useGravityTelemetry = create<GravityTelemetry>(() => ({ fastest: 0, kinetic: 0, landings: [], selected: null }));

export interface EnergySample {
  t: number;
  kinetic: number;
  potential: number;
  /** Everything that has left the mechanical system so far. */
  heat: number;
}

export interface CollisionTelemetry {
  now: EnergySample;
  impacts: number;
  hardest: number;
  /** Changes when the experiment restarts, so charts know to start over. */
  run: number;
}

export const useCollisionTelemetry = create<CollisionTelemetry>(() => ({
  now: { t: 0, kinetic: 0, potential: 0, heat: 0 },
  impacts: 0,
  hardest: 0,
  run: 0,
}));

export interface OrbitReading {
  id: string;
  distance: number;
  speed: number;
  /** Speed relative to a circular orbit at this distance. Infinite when nothing pulls. */
  ratio: number;
  eccentricity: number;
  periapsis: number;
  inbound: boolean;
  period: number;
  state: 'bound' | 'escaping' | 'gone' | 'fell';
}

export const useOrbitTelemetry = create<{
  readings: Record<string, OrbitReading>;
  /** Areas of the last few wedges swept in equal times. */
  areas: number[];
}>(() => ({ readings: {}, areas: [] }));
