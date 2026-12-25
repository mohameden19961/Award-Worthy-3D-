import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ENVIRONMENTS } from '@/data/environments';
import { STUDIES } from '@/data/experiments';
import { EXPERIMENT_NAV, LAB_NAV, PRIMARY_NAV } from '@/data/navigation';
import { QUESTIONS } from '@/data/questions';
import { escapeVelocity, fallOneMetre, surfaceGravity, UNIVERSE } from '@/data/universe';
import { duration } from '@/lib/format';
import { EMPTY_DRAFT, simulateSend, validate } from '@/lib/contact';
import { NOT_FOUND, matchRoute } from '@/routes';

const root = join(__dirname, '..');
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
const source = files(join(root, 'src')).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');

/** What each page reads from its address. */
const PARAMS: Record<string, Record<string, (v: string) => boolean>> = {
  '/experiments/gravity': { study: (v) => ['free', 'drop', 'cluster', 'binary'].includes(v), world: (v) => v in ENVIRONMENTS },
  '/experiments/collision': { setup: (v) => ['break', 'tower', 'cradle', 'empty'].includes(v) },
  '/experiments/orbits': { speed: (v) => Number(v) >= 0.3 && Number(v) <= 1.6, areas: (v) => v === '1' },
  '/universe': { object: (v) => UNIVERSE.some((o) => o.id === v) },
};
const check = (to: string) => {
  const url = new URL(to, 'https://lab.test');
  expect(matchRoute(url.pathname), to).not.toBe(NOT_FOUND);
  for (const [key, value] of url.searchParams) {
    expect(PARAMS[url.pathname]?.[key], `${to} has an unread parameter`).toBeDefined();
    expect(PARAMS[url.pathname][key](value), `${to} has a bad value`).toBe(true);
  }
};

describe('links', () => {
  it('in the navigation, studies and timeline all resolve', () => {
    [...PRIMARY_NAV, ...EXPERIMENT_NAV, ...LAB_NAV, ...STUDIES, ...QUESTIONS].forEach(({ to }) => check(to));
  });
  it('written directly in components all resolve', () => {
    const found = [...source.matchAll(/\bto="(\/[^"]*)"/g)].map((m) => m[1]);
    expect(found.length).toBeGreaterThan(8);
    found.forEach(check);
  });
  it('to local pictures point at files that exist', () => {
    const names = [...source.matchAll(/asset\('([^']+)'\)/g)].map((m) => m[1]).concat([...source.matchAll(/<Still src="([^"]+)"/g)].map((m) => `renders/${m[1]}`));
    expect(names.length).toBeGreaterThan(8);
    names.forEach((n) => expect(existsSync(join(root, 'public', n)), n).toBe(true));
  });
});

describe('universe', () => {
  const at = (id: string) => UNIVERSE.find((o) => o.id === id)!;
  // Published figures: surface gravity in m/s² and escape speed in km/s.
  it.each([
    ['moon', 1.62, 2.38],
    ['earth', 9.8, 11.19],
    ['saturn', 10.44, 35.5],
    ['jupiter', 24.79, 59.5],
    ['sun', 274, 617.7],
  ])('%s matches published values', (id, g, v) => {
    expect(surfaceGravity(at(id))! / g).toBeCloseTo(1, 2);
    expect(escapeVelocity(at(id))! / 1000 / v).toBeCloseTo(1, 2);
  });
  it('is sorted by surface gravity', () => {
    const g = UNIVERSE.map(surfaceGravity).filter((x) => x !== null);
    expect(g).toEqual([...g].sort((a, b) => a - b));
  });
  it('never exceeds light speed', () => {
    UNIVERSE.forEach((o) => expect(escapeVelocity(o) ?? 0).toBeLessThanOrEqual(299_792_458));
  });
  it('times a one-metre fall', () => {
    expect(fallOneMetre(at('earth'))).toBeCloseTo(0.452, 3);
    expect(duration(fallOneMetre(at('moon'))!)).toBe('1.11 s');
  });
});

describe('contact form', () => {
  const good = { name: 'Ada', email: 'ada@example.com', subject: 'Feathers', message: 'Why does the feather land with the hammer?' };
  it('asks for every field', () => {
    expect(Object.keys(validate(EMPTY_DRAFT))).toEqual(['name', 'email', 'subject', 'message']);
    expect(validate(good)).toEqual({});
  });
  it.each(['ada', 'ada@', 'ada@example', '@example.com', 'a b@example.com', 'ada@example..com'])('rejects %s', (email) => {
    expect(validate({ ...good, email }).email).toBeDefined();
  });
  it('ignores padding when counting', () => {
    expect(validate({ ...good, message: `short${' '.repeat(40)}` }).message).toBe('Write 15 more characters.');
  });
  it('succeeds, fails on request, and can be cancelled, without touching the network', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await expect(simulateSend(good, { delay: 1 })).resolves.toBeUndefined();
    await expect(simulateSend(good, { delay: 1, fail: true })).rejects.toThrow('simulated connection');
    const stop = new AbortController();
    const pending = simulateSend(good, { delay: 50, signal: stop.signal });
    stop.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
