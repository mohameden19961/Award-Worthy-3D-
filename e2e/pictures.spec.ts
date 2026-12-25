import { expect, open, test } from './lab.ts';

/**
 * Picture comparison, for pages that look the same every time. Scenes are left out: they are
 * simulations, and the tests of the physics say more about them than a picture would.
 * After an intended change: npx playwright test pictures --update-snapshots
 */
test.use({ allow: [/status of 404/] });
test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

for (const [name, path] of [['experiments', '/experiments'], ['about', '/about'], ['lost', '/nowhere']]) {
  test(`${name} looks the same`, async ({ page }) => {
    await open(page, path, { scene: false });
    await expect(page).toHaveScreenshot(`${name}.png`, { mask: [page.locator('main canvas')] });
  });
}

test('the settings panel looks the same', async ({ page }) => {
  await open(page, '/about', { scene: false });
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('#settings')).toHaveScreenshot('settings.png', { mask: [page.locator('#settings p')] });
});
