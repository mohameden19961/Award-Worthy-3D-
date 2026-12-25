import { expect, open, test, transport } from './lab.ts';

test('the menu opens, holds the focus, closes and leads on', async ({ page }) => {
  await open(page, '/about', { scene: false });
  const button = page.getByRole('button', { name: /menu/i });
  await button.tap();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('main')).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(button).toBeFocused();
  await button.tap();
  await page.getByRole('navigation', { name: 'Mobile' }).getByRole('link', { name: 'Universe' }).tap();
  await expect(page).toHaveTitle(/^Universe/);
  await expect(page.locator('main')).not.toHaveAttribute('inert', '');
});

test('a lab works by touch, with its panel closed and open', async ({ page }) => {
  await open(page, '/experiments/gravity');
  const { width, height } = page.viewportSize()!;
  await page.touchscreen.tap(width * 0.3, height * 0.62);
  await expect(page.getByText('9 of 28 spheres')).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Gravity' })).toBeHidden();
  await transport(page, 'Show all controls').tap();
  await expect(page.getByRole('slider', { name: 'Gravity' })).toBeVisible();
  await page.getByRole('button', { name: 'Set gravity to Jupiter' }).tap();
  await expect(page.getByRole('slider', { name: 'Gravity' })).toHaveAttribute('aria-valuetext', '24.79 m/s²');
});

test('on its side, every control of a lab stays on the screen', async ({ page }) => {
  await page.setViewportSize({ width: 780, height: 360 });
  await open(page, '/experiments/collision');
  await transport(page, 'Show all controls').tap();
  await expect(transport(page, 'Hide controls')).toBeInViewport({ ratio: 1 });
  await page.getByRole('slider', { name: 'Restitution' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('slider', { name: 'Restitution' })).toBeInViewport();
});
