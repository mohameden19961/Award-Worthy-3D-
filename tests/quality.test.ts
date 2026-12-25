import { describe, expect, it } from 'vitest';
import { Governor } from '@/lib/governor';
import { BUDGETS, rateDevice, requestedTier, TIERS, type DeviceFacts, type Tier } from '@/lib/quality';
import { parseSettings } from '@/lib/settings';

const desktop: DeviceFacts = { renderer: 'ANGLE (NVIDIA GeForce RTX 3060)', cores: 12, memory: 8, touch: false, side: 1080 };

describe('first guess about a device', () => {
  it.each<[string, Partial<DeviceFacts>, Tier, Tier]>([
    ['a desktop with a graphics card', {}, 'high', 'ultra'],
    ['a laptop with old integrated graphics', { renderer: 'ANGLE (Intel(R) UHD Graphics 620)' }, 'medium', 'ultra'],
    ['a tablet', { touch: true, side: 820, cores: 8 }, 'medium', 'high'],
    ['a small phone', { touch: true, side: 390, cores: 6, memory: 4 }, 'low', 'high'],
    ['two cores', { cores: 2 }, 'low', 'ultra'],
    ['software rendering', { renderer: 'Google SwiftShader' }, 'low', 'low'],
  ])('%s', (_, facts, start, ceiling) => {
    expect(rateDevice({ ...desktop, ...facts })).toMatchObject({ start, ceiling });
  });
  it('only accepts known tiers from the address', () => {
    expect(requestedTier('?quality=ultra')).toBe('ultra');
    expect(requestedTier('?quality=auto')).toBeNull();
    expect(requestedTier('?quality=toString')).toBeNull();
  });
  it('spends more at every tier', () => {
    const cost = (t: Tier) => {
      const b = BUDGETS[t];
      return [b.dpr[1], b.shadowMap, b.msaa, b.particles, b.heroSegments, b.sphere[0], b.raySteps];
    };
    for (let i = 1; i < TIERS.length; i++) cost(TIERS[i]).forEach((v, k) => expect(v).toBeGreaterThanOrEqual(cost(TIERS[i - 1])[k]));
  });
});

/** Runs a governor for some seconds at a steady frame rate. */
const run = (g: Governor, tier: Tier, fps: number, seconds: number, adapt = true) => {
  for (let i = 0; i < fps * seconds; i++) tier = g.frame(1 / fps, tier, adapt);
  return tier;
};

describe('governor', () => {
  it('leaves a steady 60 alone at the ceiling', () => expect(run(new Governor('high'), 'high', 60, 60)).toBe('high'));
  it('ignores the first seconds of a scene', () => expect(run(new Governor('ultra'), 'high', 10, 2.4)).toBe('high'));
  it('steps down when frames stay slow, one tier at a time', () => {
    const g = new Governor('ultra');
    const tier = run(g, 'high', 30, 6);
    expect(tier).toBe('medium');
    expect(run(g, tier, 30, 6)).toBe('low');
  });
  it('stays on low however slow it gets', () => expect(run(new Governor('low'), 'low', 5, 60)).toBe('low'));
  it('forgives one bad window', () => {
    const g = new Governor('high');
    run(g, 'high', 60, 4);
    expect(run(g, run(g, 'high', 30, 1.5), 60, 6)).toBe('high');
  });
  it('notices stutter hidden in a good average', () => {
    const g = new Governor('high');
    let tier: Tier = 'high';
    // Three quick frames, then a long one: 52 frames a second on paper.
    for (let i = 0; i < 1200 && tier === 'high'; i++) tier = g.frame(i % 4 ? 0.0125 : 0.04, tier);
    expect(tier).toBe('medium');
  });
  it('climbs after a long calm stretch', () => {
    const g = new Governor('ultra');
    expect(run(g, 'high', 60, 12)).toBe('high');
    expect(run(g, 'high', 60, 5)).toBe('ultra');
  });
  it('never goes back to a tier that was too slow', () => {
    const g = new Governor('ultra');
    const tier = run(g, 'high', 30, 6);
    expect(tier).toBe('medium');
    expect(run(g, tier, 60, 120)).toBe('medium');
  });
  it('ignores a hidden tab', () => {
    const g = new Governor('high');
    let tier = run(g, 'high', 60, 4);
    for (let i = 0; i < 20; i++) tier = run(g, g.frame(3, tier), 60, 1);
    expect(tier).toBe('high');
  });
  it('measures without changing anything when quality is fixed', () => {
    const g = new Governor('high');
    expect(run(g, 'high', 20, 20, false)).toBe('high');
    expect(g.report!.fps).toBeCloseTo(20, 0);
    expect(g.report!.late).toBe(1);
  });
});

describe('saved settings', () => {
  it('reads back what was written', () => {
    const settings = { quality: 'low', shortcuts: false, calm: true };
    expect(parseSettings(JSON.stringify(settings))).toEqual(settings);
  });
  it('fills in what an older version did not save', () => expect(parseSettings('{"quality":"low"}')).toEqual({ quality: 'low', shortcuts: true, calm: false }));
  it.each([[null], ['nonsense'], ['null'], ['[]'], ['{"quality":"extreme","shortcuts":"no","calm":1}']])('falls back on %s', (text) => {
    expect(parseSettings(text)).toEqual({ quality: 'auto', shortcuts: true, calm: false });
  });
});
