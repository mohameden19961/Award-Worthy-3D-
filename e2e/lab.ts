import { test as base, expect, type Page } from '@playwright/test';

/** Low quality keeps processor-drawn scenes quick. It changes how things look, not how they behave. */
export const at = (path: string) => `${path}${path.includes('?') ? '&' : '?'}quality=low`;

/** Opens a page and waits until it can be used: loader gone, first picture drawn where there is one. */
export async function open(page: Page, path: string, { scene = true } = {}) {
  const response = await page.goto(at(path));
  await expect(page.locator('main h1')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[inert] main')).toHaveCount(0, { timeout: 30_000 });
  if (scene) await expect(page.locator('[data-painted="true"]').first()).toBeAttached({ timeout: 40_000 });
  return response;
}

export const transport = (page: Page, name: string | RegExp) => page.getByRole('complementary', { name: 'Controls' }).getByRole('button', { name });

/** Every test fails on an uncaught error, a logged error or a blocked resource, whatever else it checks. */
export const test = base.extend<{ allow: RegExp[]; clean: void }>({
  allow: [[], { option: true }],
  clean: [
    async ({ page, allow }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
      await use();
      expect(problems.filter((text) => !allow.some((pattern) => pattern.test(text)))).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
