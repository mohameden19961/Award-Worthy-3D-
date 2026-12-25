export type EnvironmentId = 'earth' | 'moon' | 'mars' | 'jupiter' | 'void';

export interface LabEnvironment {
  id: EnvironmentId;
  name: string;
  /** Surface gravity in m/s². For the void this is the mutual attraction strength instead. */
  gravity: number;
  /** Air density at the reference level, kg/m³. */
  air: number;
  note: string;
  floor: string;
  floorDark: string;
  sky: string;
  key: string;
  fill: string;
  terrain: number;
}

/** Real surface values. Jupiter has no ground, so its floor is a platform at the 1 bar level. */
export const ENVIRONMENTS: Record<EnvironmentId, LabEnvironment> = {
  earth: { id: 'earth', name: 'Earth', gravity: 9.81, air: 1.225, note: 'Thick air. Light spheres hit terminal velocity first, so heavy ones win a long drop.', floor: '#2b3a5e', floorDark: '#0b1020', sky: '#0b1226', key: '#dfeaff', fill: '#4d7dff', terrain: 0.12 },
  moon: { id: 'moon', name: 'Moon', gravity: 1.62, air: 0, note: 'No air at all. Everything falls together, whatever it weighs.', floor: '#83858f', floorDark: '#191a20', sky: '#050609', key: '#ffffff', fill: '#30344a', terrain: 0.55 },
  mars: { id: 'mars', name: 'Mars', gravity: 3.71, air: 0.02, note: 'Air one sixtieth as dense as ours. Drag barely registers.', floor: '#8a4a35', floorDark: '#1c0d0c', sky: '#1a0f12', key: '#ffd9c2', fill: '#8b5cff', terrain: 0.4 },
  jupiter: { id: 'jupiter', name: 'Jupiter', gravity: 24.79, air: 0.16, note: 'A platform at the 1 bar level. Two and a half times your weight on Earth.', floor: '#a88a72', floorDark: '#241a1a', sky: '#1a1418', key: '#ffe9d2', fill: '#a07cff', terrain: 0.2 },
  void: { id: 'void', name: 'Deep space', gravity: 6, air: 0, note: 'No ground and no down. The spheres pull on each other, and the lattice shows how hard.', floor: '#12131c', floorDark: '#08090d', sky: '#07070d', key: '#ccd4ff', fill: '#8b7cff', terrain: 0 },
};

export const ENVIRONMENT_LIST = Object.values(ENVIRONMENTS);
