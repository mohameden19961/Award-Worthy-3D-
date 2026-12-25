import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { headOf, robots, sitemap } from '../scripts/pages';
import { canonical, documentTitle, LOST, PAGES, SITE_URL } from '@/data/site';

const root = join(__dirname, '..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');
const all = [...PAGES, LOST];

describe('page descriptions', () => {
  it.each(PAGES.map((p) => [p.path, p] as const))('%s fits a search result', (_, page) => {
    expect(documentTitle(page).length).toBeLessThanOrEqual(60);
    expect(page.description.length).toBeGreaterThanOrEqual(50);
    expect(page.description.length).toBeLessThanOrEqual(160);
  });
  it('are all different', () => {
    expect(new Set(all.map(documentTitle)).size).toBe(all.length);
    expect(new Set(all.map((p) => p.description)).size).toBe(all.length);
  });
  it('name source files that exist', () => {
    all.flatMap((p) => p.needs).forEach((file) => expect(existsSync(join(root, file)), file).toBe(true));
  });
});

describe('static HTML', () => {
  it('has one title, description and address per page, with full URLs for previews', () => {
    for (const page of PAGES) {
      const head = headOf(page);
      expect(head.match(/<title>/g)).toHaveLength(1);
      expect(head).toContain(`<link rel="canonical" href="${canonical(page.path)}" />`);
      expect(head).toContain(`property="og:url" content="${canonical(page.path)}"`);
      expect(head).toContain(`property="og:image" content="${SITE_URL}/og.jpg"`);
    }
  });
  it('keeps the 404 page out of search results', () => {
    expect(headOf(LOST)).toContain('content="noindex"');
    expect(headOf(LOST)).not.toContain('canonical');
  });
  it('escapes what it inserts', () => {
    expect(headOf({ ...LOST, title: '<b>"A" & B</b>' })).toContain('<title>&lt;b>&quot;A&quot; &amp; B&lt;/b>');
  });
  it('lists every page in the sitemap, and the sitemap in robots.txt', () => {
    const listed = [...sitemap().matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(listed).toEqual(PAGES.map((p) => canonical(p.path)));
    expect(robots()).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
  });
  it('points the manifest at icons that exist', () => {
    const { icons } = JSON.parse(read('public/site.webmanifest')) as { icons: Array<{ src: string }> };
    icons.forEach(({ src }) => expect(statSync(join(root, 'public', src)).size, src).toBeGreaterThan(1000));
  });
});

describe('security policy', () => {
  const rules = JSON.parse(read('vercel.json')) as { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> };
  const everywhere = Object.fromEntries(rules.headers.find((r) => r.source === '/(.*)')!.headers.map((h) => [h.key, h.value]));
  const policy = Object.fromEntries(everywhere['Content-Security-Policy'].split('; ').map((d) => [d.split(' ')[0], d.split(' ').slice(1)]));

  it('allows nothing by default, and no other site anywhere', () => {
    expect(policy['default-src']).toEqual(["'none'"]);
    for (const [directive, sources] of Object.entries(policy)) {
      for (const source of sources) expect(source, directive).toMatch(/^('self'|'none'|'wasm-unsafe-eval'|'sha256-[^']+'|data:|blob:)$/);
    }
    expect(policy['frame-ancestors']).toEqual(["'none'"]);
    expect(policy['form-action']).toEqual(["'none'"]);
  });
  it('is not undermined by inline code in the page', () => {
    const html = read('index.html');
    expect(html).not.toMatch(/<style|\sstyle=|\son\w+=|<script(?![^>]*\ssrc=)/);
  });
  it('sends the other protective headers', () => {
    expect(everywhere).toMatchObject({ 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Opener-Policy': 'same-origin' });
  });
});
