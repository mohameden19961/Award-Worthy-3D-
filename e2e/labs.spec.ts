import type { Page } from '@playwright/test';
import { expect, open, test, transport } from './lab.ts';

const number = async (page: Page, label: string) => Number.parseFloat(await page.locator('dl div', { has: page.getByText(label, { exact: true }) }).first().locator('dd').innerText());

test.describe('gravity lab', () => {
  test('spheres fall, stop when paused, and start over', async ({ page }) => {
    await open(page, '/experiments/gravity?study=drop&world=moon');
    await expect.poll(() => number(page, 'Fastest sphere')).toBeGreaterThan(0.5);
    await transport(page, 'Pause simulation').click();
    await page.waitForTimeout(400); // Numbers are published a few times a second.
    const still = await number(page, 'Fastest sphere');
    await page.waitForTimeout(1000);
    expect(await number(page, 'Fastest sphere')).toBe(still);
    await transport(page, 'Reset simulation').click();
    await expect(transport(page, 'Pause simulation')).toBeVisible();
    await expect.poll(() => number(page, 'Fastest sphere')).toBeLessThan(still + 0.01);
  });

  test('a sphere can be added by clicking the ground, removed and brought back', async ({ page }) => {
    await open(page, '/experiments/gravity');
    const count = page.getByText(/^\d+ of 28 spheres$/);
    await expect(count).toHaveText('8 of 28 spheres');
    await page.mouse.click(420, 700);
    await expect(count).toHaveText('9 of 28 spheres');
    await page.getByRole('button', { name: 'Pick next sphere' }).click();
    await page.getByRole('button', { name: 'Remove picked sphere' }).click();
    await expect(count).toHaveText('8 of 28 spheres');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(count).toHaveText('9 of 28 spheres');
  });

  test('a picked sphere can be pushed without dragging', async ({ page }) => {
    await open(page, '/experiments/gravity');
    await page.getByRole('button', { name: 'Pick next sphere' }).click();
    const speed = async () => Number.parseFloat((await page.getByText(/^Moving at/).innerText()).replace('Moving at ', ''));
    await expect.poll(speed, { timeout: 30_000 }).toBeLessThan(0.1);
    await page.getByRole('button', { name: 'Push up' }).click();
    await expect.poll(speed).toBeGreaterThan(0.3);
  });
});

test('collision lab: a launch causes impacts and energy turns to heat', async ({ page }) => {
  await open(page, '/experiments/collision');
  expect(await number(page, 'Impacts')).toBe(0);
  await page.keyboard.press('l');
  await expect.poll(() => number(page, 'Impacts'), { timeout: 30_000 }).toBeGreaterThan(5);
  await expect.poll(() => number(page, 'Hardest')).toBeGreaterThan(1);
  await transport(page, 'Reset simulation').click();
  await expect.poll(() => number(page, 'Impacts')).toBe(0);
});

test('orbits lab: probes launch, and slow planets fall into the star', async ({ page }) => {
  await open(page, '/experiments/orbits');
  await page.getByRole('button', { name: 'Launch a probe at this speed' }).click();
  await expect(page.getByText('5 planets, 1 probe')).toBeVisible();
  const speed = page.getByRole('slider', { name: /speed/i }).first();
  await speed.focus();
  await page.keyboard.press('Home');
  await expect(page.getByText(/fell into the star\./)).toBeVisible({ timeout: 40_000 });
});

test('universe: objects open from the list, the arrows and the address', async ({ page }) => {
  await open(page, '/universe?object=saturn');
  await expect(page.getByRole('heading', { name: 'Saturn' })).toBeVisible();
  await page.getByRole('button', { name: /next/i }).first().click();
  await expect(page.getByRole('heading', { name: 'Jupiter' })).toBeVisible();
  await expect(page).toHaveURL(/object=jupiter/);
});

test('leaving a lab releases its graphics', async ({ page }) => {
  await page.addInitScript(() => {
    const made: Array<WeakRef<WebGL2RenderingContext>> = [];
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
      const context = original.apply(this, args);
      if (context instanceof WebGL2RenderingContext) made.push(new WeakRef(context));
      return context;
    } as typeof original;
    Object.assign(window, { live: () => made.filter((r) => r.deref() && !r.deref()!.isContextLost()).length });
  });
  await open(page, '/experiments/gravity');
  const live = () => page.evaluate(() => (window as unknown as { live: () => number }).live());
  expect(await live()).toBeGreaterThan(0);
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'About' }).click();
  await expect(page).toHaveTitle(/^About/);
  await expect.poll(live).toBe(0);
});
