import { canonical, documentTitle, LOST, type PageInfo } from '@/data/site';

/**
 * Keeps the tab title, the description and the address used for sharing in step with the page
 * on screen. The HTML file carries the first page's; see scripts/pages.ts.
 */
export function describePage(page: PageInfo) {
  document.title = documentTitle(page);
  document.querySelector('meta[name="description"]')?.setAttribute('content', page.description);
  const link = document.querySelector('link[rel="canonical"]');
  if (page.path === LOST.path) {
    link?.remove();
    return;
  }
  const next = link ?? document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'canonical' }));
  next.setAttribute('href', canonical(page.path));
}
