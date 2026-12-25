import { expect, open, test } from './lab.ts';

test('Galileo’s ship moves without jumps, and gives its answer', async ({ page }) => {
  // The drawing starts by moving the pen to the ship, so the first move of each frame is where the ship is.
  await page.addInitScript(() => {
    const seen = ((window as unknown as { ship: number[] }).ship = []) as number[];
    let fresh = false;
    const { clearRect, translate } = CanvasRenderingContext2D.prototype;
    const isShip = (ctx: CanvasRenderingContext2D) => /mast/.test(ctx.canvas.getAttribute('aria-label') ?? '');
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (isShip(this)) fresh = true;
      return clearRect.apply(this, args);
    };
    CanvasRenderingContext2D.prototype.translate = function (x, y) {
      if (fresh && isShip(this)) seen.push(x);
      fresh = false;
      return translate.call(this, x, y);
    };
  });
  await open(page, '/about', { scene: false });
  await page.locator('canvas[aria-label*="mast"]').scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Behind the mast' }).click();
  await expect(page.getByText('Not behind. It lands at the foot of the mast.')).toBeFocused({ timeout: 20_000 });
  await page.waitForTimeout(800);
  await page.getByText('From the deck', { exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByText('From the shore', { exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Ask me again' }).click();
  await expect(page.getByRole('button', { name: 'Behind the mast' })).toBeEnabled();
  await page.waitForTimeout(1200);
  const ship = await page.evaluate(() => (window as unknown as { ship: number[] }).ship);
  const steps = ship.slice(1).map((x, i) => Math.abs(x - ship[i]));
  expect(Math.max(...ship) - Math.min(...ship), 'it crosses the picture').toBeGreaterThan(150);
  // A slow machine draws fewer frames and takes bigger steps, but never the whole way at once.
  expect(Math.max(...steps)).toBeLessThan(70);
});
