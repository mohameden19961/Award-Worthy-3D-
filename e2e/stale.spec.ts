import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, test } from './lab.ts';

/**
 * The live server lets browsers keep a "not found" as long as a file. Playwright's own way of
 * breaking requests switches the browser's cache off, so these tests bring their own server,
 * which sends the headers of vercel.json.
 */
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const RULES = (JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> }).headers;

let server: Server;
let origin = '';
/** Files matching this answer 404, as many times as `times` says. */
let missing = { file: /^$/, times: 0 };
let refused = 0;

test.beforeAll(async () => {
  server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? '/').split('?')[0]);
    for (const rule of RULES) if (new RegExp(`^${rule.source}$`).test(path)) for (const { key, value } of rule.headers) response.setHeader(key, value);
    let file = join('dist', path);
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    const gone = missing.file.test(path) && refused < missing.times;
    if (gone) refused++;
    if (gone || !existsSync(file)) return response.writeHead(404, { 'Content-Type': 'text/html' }).end('Not found');
    response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => void server.close());
test.use({ allow: [/404|dynamically imported module|\[gravity-lab\]|preload CSS|physics engine|MIME type/i] });

/** One of the pieces the home page is made of. Their names change whenever the build divides the code differently. */
const piece = readFileSync('dist/index.html', 'utf8').match(/rel="modulepreload"[^>]*href="(\/assets\/(?!Home-|index-)[^"]+\.js)"/)![1];

const cases = [
  { what: 'a page', path: '/', file: /\/Home-[^/]*\.js$/ },
  { what: 'a small part of a page', path: '/', file: new RegExp(piece.replaceAll('.', '\\.')) },
  { what: 'the script everything starts from', path: '/', file: /\/assets\/index-[^/]*\.js$/ },
  { what: 'the main style sheet', path: '/about', file: /\/assets\/index-[^/]*\.css$/ },
  { what: 'a 3D scene', path: '/experiments/gravity', file: /\/GravityLabScene-[^/]*\.js$/ },
  { what: 'the physics engine', path: '/experiments/gravity', file: /\.wasm$/ },
];

for (const { what, path, file } of cases) {
  test(`missing once: ${what} comes back without help`, async ({ page }) => {
    missing = { file, times: 1 };
    refused = 0;
    await page.goto(`${origin}${path}?quality=low`);
    await expect.poll(() => refused).toBe(1);
    if (path !== '/about') await expect(page.locator('[data-painted="true"]').first()).toBeAttached({ timeout: 40_000 });
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.getByText(/didn’t load/)).toHaveCount(0);
    // Styled, which takes a reload if it was the style sheet that failed.
    await expect(page.locator('body')).toHaveCSS('font-family', /Hanken/);
  });
}

for (const { what, file } of cases.slice(0, 3)) {
  test(`missing for longer: ${what} comes back with the button`, async ({ page }) => {
    missing = { file, times: Infinity };
    refused = 0;
    await page.goto(`${origin}/?quality=low`);
    await expect(page.getByText(/didn’t load/)).toBeVisible({ timeout: 30_000 });
    const before = refused;
    await page.waitForTimeout(1500);
    expect(refused, 'it does not keep asking by itself').toBe(before);
    missing.times = 0;
    await page.getByRole('button', { name: 'Reload the page' }).click();
    await expect(page.locator('[data-painted="true"]').first()).toBeAttached({ timeout: 40_000 });
    await expect(page.getByText(/didn’t load/)).toHaveCount(0);
  });
}
