import { describe, expect, it } from 'vitest';
import { hasStrayed, isFiniteVec, limitSpeed, MAX_THROW, type Arena } from '@/physics/guard';
import { vec } from '@/physics/vec';

const arena: Arena = { radius: 9, floor: -4, ceiling: 58 };
const still = vec();

describe('speed limit', () => {
  it('leaves slow bodies alone', () => expect(limitSpeed(vec(3, 4, 0), 10)).toEqual(vec(3, 4, 0)));
  it('keeps the direction of fast ones', () => {
    const v = limitSpeed(vec(300, 400, 0), 10);
    expect(v.x).toBeCloseTo(6, 10);
    expect(v.y).toBeCloseTo(8, 10);
  });
  it('holds however often a push repeats', () => {
    let v = vec();
    for (let i = 0; i < 1000; i++) v = limitSpeed(vec(v.x + 2.4, v.y, v.z), MAX_THROW);
    expect(v.x).toBeCloseTo(MAX_THROW, 9);
  });
  it('turns nonsense into rest', () => {
    expect(limitSpeed(vec(Number.NaN, 1, 1), 10)).toEqual(still);
    expect(limitSpeed(vec(Infinity, 0, 0), 10)).toEqual(still);
  });
});

describe('arena', () => {
  it('accepts anything inside', () => {
    expect(hasStrayed(vec(5, 0.4, -5), vec(0, 22, 0), arena)).toBe(false);
    expect(hasStrayed(vec(0, 57, 0), still, arena)).toBe(false);
  });
  it.each([
    ['above', vec(0, 875, 0)],
    ['to the side', vec(260, 3, 0)],
    ['below', vec(0, -5, 0)],
    ['nowhere', vec(Number.NaN, 0, 0)],
  ])('notices a body %s', (_, at) => expect(hasStrayed(at, still, arena)).toBe(true));
  it('notices a broken velocity', () => expect(hasStrayed(vec(), vec(0, Number.NaN, 0), arena)).toBe(true));
  it('knows a finite vector', () => {
    expect(isFiniteVec(vec(1, 2, 3))).toBe(true);
    expect(isFiniteVec(vec(1, Infinity, 3))).toBe(false);
  });
});
