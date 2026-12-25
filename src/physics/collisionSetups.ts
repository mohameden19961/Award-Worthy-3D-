import { mulberry32 } from '@/lib/math';

export type SetupId = 'break' | 'tower' | 'cradle' | 'empty';
export type ShapeId = 'sphere' | 'box' | 'cylinder';
export type ToneId = 'steel' | 'copper' | 'chalk' | 'ink';

export interface PieceSpec {
  id: number;
  shape: ShapeId;
  /** Half extents. Spheres use x as the radius, cylinders x as radius and y as half height. */
  half: [number, number, number];
  mass: number;
  tone: ToneId;
  position: [number, number, number];
  turn?: number;
  striker?: boolean;
}

export const FLOOR = { x: 7.4, back: -3.4, front: 4.2 };
export const STRIKER_START: [number, number, number] = [-4.9, 0.56, 0];
export const SIZE_RANGE = [0.2, 0.8] as const;
export const MASS_RANGE = [0.5, 20] as const;

/** Lowest height the centre of a piece can rest at. */
export const restHeight = (piece: PieceSpec) => (piece.shape === 'sphere' ? piece.half[0] : Math.min(...piece.half));

let nextId = 1;
export const createPiece = (piece: Omit<PieceSpec, 'id'>): PieceSpec => ({ ...piece, id: nextId++ });

export const createStriker = (mass: number) => createPiece({ shape: 'sphere', half: [0.56, 0.56, 0.56], mass, tone: 'copper', position: STRIKER_START, striker: true });

function rack(): PieceSpec[] {
  const r = 0.36;
  const gap = 0.004;
  const pieces: PieceSpec[] = [];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i <= row; i++) {
      const heavy = (row + i) % 3 === 0;
      pieces.push(
        createPiece({
          shape: 'sphere',
          half: [r, r, r],
          mass: 2,
          tone: heavy ? 'ink' : 'steel',
          position: [-0.2 + row * (r * Math.sqrt(3) + gap), r, (i - row / 2) * (2 * r + gap)],
        }),
      );
    }
  }
  return pieces;
}

function tower(): PieceSpec[] {
  const random = mulberry32(9);
  const pieces: PieceSpec[] = [];
  const [w, h, d] = [0.24, 0.2, 0.8];
  for (let level = 0; level < 9; level++) {
    const across = level % 2 === 0;
    for (let i = -1; i <= 1; i++) {
      // Three blocks to a floor, the middle one left out higher up so the tower can fail in interesting ways.
      if (level > 2 && level % 3 === 0 && i === 0) continue;
      const jitter = (random() - 0.5) * 0.012;
      const offset = i * (w * 2 + 0.03);
      pieces.push(
        createPiece({
          shape: 'box',
          half: [w, h, d],
          mass: 1.2,
          tone: level % 3 === 1 ? 'ink' : 'chalk',
          position: across ? [0.4 + offset, h + level * h * 2, jitter] : [0.4 + jitter, h + level * h * 2, offset],
          turn: across ? 0 : Math.PI / 2,
        }),
      );
    }
  }
  return pieces;
}

function loose(): PieceSpec[] {
  return [
    createPiece({ shape: 'box', half: [0.5, 0.5, 0.5], mass: 6, tone: 'chalk', position: [0.4, 0.5, -0.2], turn: 0.5 }),
    createPiece({ shape: 'cylinder', half: [0.38, 0.62, 0.38], mass: 3, tone: 'steel', position: [2.1, 0.62, 0.5] }),
    createPiece({ shape: 'sphere', half: [0.32, 0.32, 0.32], mass: 1, tone: 'ink', position: [3.4, 0.32, -0.8] }),
  ];
}

export function buildSetup(setup: SetupId, strikerMass: number): PieceSpec[] {
  if (setup === 'cradle') return [];
  const pieces = setup === 'break' ? rack() : setup === 'tower' ? tower() : loose();
  return [createStriker(strikerMass), ...pieces];
}
