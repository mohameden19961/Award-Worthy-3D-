import { afterEach, describe, expect, it, vi } from 'vitest';

const init = vi.hoisted(() => vi.fn());
vi.mock('@dimforge/rapier3d-compat', () => ({ init }));

afterEach(() => {
  vi.resetModules();
  init.mockReset();
});

describe('starting the physics engine', () => {
  it('happens once, however many scenes ask', async () => {
    const { preloadRapier } = await import('@/physics/rapier');
    await Promise.all([preloadRapier(), preloadRapier(), preloadRapier()]);
    expect(init).toHaveBeenCalledOnce();
  });

  it('is not repeated by itself after a failure, only when someone asks for another try', async () => {
    init.mockRejectedValueOnce(new Error('offline'));
    const { preloadRapier, retryRapier } = await import('@/physics/rapier');
    const first = preloadRapier();
    await expect(first).rejects.toThrow('offline');
    expect(preloadRapier()).toBe(first);
    expect(init).toHaveBeenCalledOnce();
    await expect(retryRapier()).resolves.toBeDefined();
    expect(init).toHaveBeenCalledTimes(2);
    await retryRapier();
    expect(init).toHaveBeenCalledTimes(2);
  });
});
