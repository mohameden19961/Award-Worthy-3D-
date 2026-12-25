import { expect, open, test, transport } from './lab.ts';

test.describe('when something goes wrong', () => {
  test('without WebGL every scene has a still picture and the labs explain', async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return type.startsWith('webgl') ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof original;
    });
    await open(page, '/experiments/gravity', { scene: false });
    await expect(page.getByRole('heading', { name: 'This lab needs 3D graphics' })).toBeVisible();
    await expect(page.locator('main canvas')).toHaveCount(0);
  });

  test.describe('a missing file', () => {
    test.use({ allow: [/Failed to (load resource|fetch)|ERR_FAILED|\[gravity-lab\]|physics engine|dynamically imported module|error/i] });

    test('the physics engine: the lab says so and can try again', async ({ page }) => {
      let broken = true;
      let asked = 0;
      await page.route('**/*.wasm', (route) => {
        asked++;
        return broken ? route.abort() : route.continue();
      });
      await page.goto('/experiments/gravity?quality=low');
      const retry = page.getByRole('button', { name: /try again|restart|retry/i }).first();
      await expect(retry).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(500);
      expect(asked).toBeLessThan(4); // It once asked again without end.
      broken = false;
      await retry.click();
      await expect(transport(page, 'Pause simulation')).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('[data-painted="true"]').first()).toBeAttached({ timeout: 40_000 });
    });

    test('a page left over from an older release: one reload fixes it', async ({ page }) => {
      await open(page, '/about', { scene: false });
      let refused = 0;
      await page.route('**/assets/Experiments-*.js', (route) => (refused++ ? route.continue() : route.abort()));
      await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Experiments' }).click();
      await expect(page).toHaveTitle(/^Experiments/, { timeout: 20_000 });
      await expect(page.getByRole('heading', { level: 1 })).toContainText(/experiments/i);
    });
  });
});

test('asked for less motion, pages change without the curtain and pictures hold still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/about', { scene: false });
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Experiments' }).click();
  await expect(page).toHaveTitle(/^Experiments/);
  await page.waitForTimeout(1000); // The page appears first, then it holds still.
  const first = await page.screenshot();
  await page.waitForTimeout(700);
  expect((await page.screenshot()).equals(first)).toBe(true);
});
