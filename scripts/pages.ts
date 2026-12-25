import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin, ResolvedConfig, Rollup } from 'vite';
import { canonical, documentTitle, LOST, PAGES, SITE_NAME, SITE_URL, type PageInfo } from '../src/data/site.ts';

/** Where a page's own tags go in index.html. */
const SLOT = '<!-- page -->';
/** The Latin cuts of the two typefaces every first screen uses. */
const FONTS = ['anybody-latin-standard-normal', 'hanken-grotesk-latin-wght-normal'];
const ENGINE = 'rapier3d-compat/rapier.mjs';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const meta = (key: 'name' | 'property', name: string, content: string) => `<meta ${key}="${name}" content="${escape(content)}" />`;

/** Title, description and link preview of one page. */
export function headOf(page: PageInfo): string {
  const title = documentTitle(page);
  const lost = page.path === LOST.path;
  return [
    `<title>${escape(title)}</title>`,
    meta('name', 'description', page.description),
    ...(lost
      ? [meta('name', 'robots', 'noindex')]
      : [
          `<link rel="canonical" href="${canonical(page.path)}" />`,
          meta('property', 'og:type', 'website'),
          meta('property', 'og:site_name', SITE_NAME),
          meta('property', 'og:title', title),
          meta('property', 'og:description', page.description),
          meta('property', 'og:url', canonical(page.path)),
          meta('property', 'og:image', `${SITE_URL}/og.jpg`),
          meta('property', 'og:image:width', '1200'),
          meta('property', 'og:image:height', '630'),
          meta('property', 'og:image:alt', 'Dark glass spheres circle a larger one among stars. Text: The universe is your playground.'),
          meta('name', 'twitter:card', 'summary_large_image'),
        ]),
  ].join('\n    ');
}

export const sitemap = () =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PAGES.map((p) => `  <url><loc>${canonical(p.path)}</loc></url>`).join('\n')}\n</urlset>\n`;

export const robots = () => `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;

type Chunk = Rollup.OutputChunk & { viteMetadata?: { importedCss: Set<string> } };

/** Preload tags for everything a page needs before it can be shown. */
function preloads(page: PageInfo, bundle: Rollup.OutputBundle, base: string, missing: (what: string) => never): string {
  const names = Object.keys(bundle);
  const chunks = Object.values(bundle).filter((file): file is Chunk => file.type === 'chunk');
  const js = new Set<string>();
  const css = new Set<string>();
  const add = (chunk: Chunk) => {
    if (chunk.isEntry || js.has(chunk.fileName)) return;
    js.add(chunk.fileName);
    chunk.viteMetadata?.importedCss.forEach((file) => css.add(file));
    chunk.imports.forEach((name) => bundle[name]?.type === 'chunk' && add(bundle[name] as Chunk));
  };
  for (const file of [...page.needs, ...(page.physics ? [ENGINE] : [])]) {
    add(chunks.find((c) => Object.keys(c.modules).some((id) => id.split('?')[0].endsWith(file))) ?? missing(file));
  }
  const asset = (test: (name: string) => boolean, what: string) => names.find(test) ?? missing(what);
  const fonts = FONTS.map((font) => asset((n) => n.includes(font) && n.endsWith('.woff2'), font));
  return [
    ...fonts.map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${base}${f}">`),
    ...(page.physics ? [`<link rel="preload" as="fetch" crossorigin href="${base}${asset((n) => n.endsWith('.wasm'), 'the physics engine')}">`] : []),
    ...[...css].map((f) => `<link rel="preload" as="style" crossorigin href="${base}${f}">`),
    ...[...js].map((f) => `<link rel="modulepreload" crossorigin href="${base}${f}">`),
  ].join('\n    ');
}

/**
 * Writes one HTML file per page, plus 404.html, sitemap.xml and robots.txt.
 *
 * The application is the same in each. What differs is what a crawler, a link preview or the
 * browser's preloader reads before any script runs. It all comes from src/data/site.ts.
 */
export function pages(): Plugin {
  let config: ResolvedConfig;
  const [home] = PAGES;
  return {
    name: 'pages',
    configResolved(resolved) {
      config = resolved;
    },
    transformIndexHtml: {
      order: 'post',
      // The build replaces the slot below, once per page.
      handler: (html) => (config.command === 'serve' ? html.replace(SLOT, headOf(home)) : html),
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const index = bundle['index.html'];
        if (index?.type !== 'asset') return this.error('index.html is missing from the build.');
        const template = String(index.source);
        if (!template.includes(SLOT)) return this.error(`index.html has lost its ${SLOT} comment.`);
        const { base } = config;
        const missing = (what: string): never => this.error(`Nothing in the build matches ${what}. Check src/data/site.ts.`);
        const render = (page: PageInfo) => template.replace(SLOT, () => `${headOf(page)}\n    ${preloads(page, bundle, base, missing)}`);

        index.source = render(home);
        // A relative base means one folder opened anywhere, with addresses after a #.
        if (!base.startsWith('/')) return;
        for (const page of PAGES.slice(1)) this.emitFile({ type: 'asset', fileName: `${page.path.slice(1)}/index.html`, source: render(page) });
        this.emitFile({ type: 'asset', fileName: '404.html', source: render(LOST) });
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap() });
        this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots() });
      },
    },
    /** Makes `npm run preview` find the page files and answer unknown addresses the way the real host does. */
    configurePreviewServer(server) {
      const out = join(server.config.root, server.config.build.outDir);
      const lost = join(out, '404.html');
      if (!existsSync(lost)) return;
      server.middlewares.use((request, response, next) => {
        const { pathname, search } = new URL(request.url ?? '/', 'http://preview');
        const file = join(out, decodeURIComponent(pathname));
        if (existsSync(join(file, 'index.html'))) request.url = `${pathname.replace(/\/$/, '')}/index.html${search}`;
        else if (!existsSync(file)) {
          response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', ...server.config.preview.headers });
          return response.end(readFileSync(lost));
        }
        next();
      });
    },
  };
}
