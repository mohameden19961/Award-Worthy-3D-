import { expect, open, test } from './lab.ts';

test('the header leads to every main page and marks the current one', async ({ page }) => {
  await open(page, '/about', { scene: false });
  const header = page.getByRole('navigation', { name: 'Primary' });
  for (const [name, path] of [['Experiments', '/experiments'], ['Universe', '/universe'], ['About', '/about'], ['Home', '/']]) {
    await header.getByRole('link', { name }).click();
    await expect(page).toHaveURL((url) => url.pathname === path);
    await expect(header.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
    await expect(header.locator('[aria-current]')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`vercel\\.app${path}$`));
  }
});

test('Back and Forward return to the pages before and after', async ({ page }) => {
  await open(page, '/about', { scene: false });
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Experiments' }).click();
  await expect(page).toHaveTitle(/^Experiments/);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('A good place to be wrong');
  await page.goForward();
  await expect(page).toHaveTitle(/^Experiments/);
});

test('the last click wins when someone changes their mind on the way', async ({ page }) => {
  await open(page, '/about', { scene: false });
  // Both clicks happen inside the page. Sent from outside, the second could arrive after the change.
  await page.evaluate(async () => {
    const link = (name: string) => [...document.querySelectorAll<HTMLElement>('header nav a')].find((a) => a.textContent?.startsWith(name))!;
    link('Universe').click();
    await new Promise((resolve) => setTimeout(resolve, 80));
    link('Experiments').click();
  });
  await expect(page).toHaveTitle(/^Experiments/);
});

test('a keyboard can skip the header, and focus follows to a new page', async ({ page }) => {
  await open(page, '/about', { scene: false });
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Experiments' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle(/^Experiments/);
  await expect(page.locator('main')).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'Experiments page' })).toBeAttached();
});

test('settings survive a reload', async ({ page }) => {
  await open(page, '/about', { scene: false });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('switch', { name: 'Less motion' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-calm', '');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('switch', { name: 'Less motion' })).toHaveAttribute('aria-checked', 'true');
});
