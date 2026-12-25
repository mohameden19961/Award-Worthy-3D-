import AxeBuilder from '@axe-core/playwright';
import { canonical, documentTitle, LOST, PAGES } from '../src/data/site.ts';
import { expect, open, test } from './lab.ts';

const WITHOUT_SCENE = ['/experiments', '/about'];

for (const page of PAGES) {
  test(`${page.path} opens, fits and is accessible`, async ({ page: tab, request }) => {
    const html = await (await request.get(page.path)).text();
    expect(html).toContain(`<title>${documentTitle(page)}</title>`);
    expect(html).toContain(`<link rel="canonical" href="${canonical(page.path)}" />`);

    const response = await open(tab, page.path, { scene: !WITHOUT_SCENE.includes(page.path) });
    expect(response?.status()).toBe(200);
    await expect(tab).toHaveTitle(documentTitle(page));
    await expect(tab.getByRole('heading', { level: 1 })).toHaveCount(1);
    expect(await tab.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    // Entrances take a moment, and half-faded text fails any contrast check.
    await expect(async () => {
      const { violations } = await new AxeBuilder({ page: tab }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
    }).toPass({ timeout: 20_000 });
  });
}

test.describe('an address that does not exist', () => {
  // The browser logs the 404 answer itself.
  test.use({ allow: [/status of 404/] });
  test('says so, with the right status, and leads back', async ({ page }) => {
    const response = await open(page, '/nowhere/at/all', { scene: false });
    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle(documentTitle(LOST));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    await page.getByRole('main').getByRole('link').first().click();
    await expect(page).not.toHaveTitle(documentTitle(LOST));
  });
});

test('robots.txt and the sitemap are real files', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.headers()['content-type']).toContain('text/plain');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap.match(/<loc>/g)).toHaveLength(PAGES.length);
});
