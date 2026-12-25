import { expect, open, test } from './lab.ts';

test('the form checks what was written and sends nothing', async ({ page }) => {
  await open(page, '/contact');
  await page.getByRole('button', { name: /^Send/ }).click();
  await expect(page.getByRole('textbox', { name: 'Name' })).toBeFocused();
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(4);

  await page.getByRole('textbox', { name: 'Name' }).fill('Ada Lovelace');
  await page.getByRole('textbox', { name: 'Email' }).fill('ada@example.com');
  await page.getByRole('textbox', { name: 'Subject' }).fill('Feathers');
  await page.getByRole('textbox', { name: /Message/ }).fill('Why does the feather land with the hammer?');
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);

  const requests: string[] = [];
  page.on('request', (request) => request.method() !== 'GET' && requests.push(request.url()));
  await page.getByRole('switch', { name: 'Pretend the connection fails' }).click();
  await page.getByRole('button', { name: /^Send/ }).click();
  await expect(page.getByRole('alert')).toContainText('Everything you wrote is still here.');
  await page.getByRole('switch', { name: 'Pretend the connection fails' }).click();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Passed every check' })).toBeFocused();
  expect(requests).toEqual([]);
});
