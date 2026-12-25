import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

/** What jsdom leaves out. Only the parts the interface asks for, with neutral answers. */
const media = (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() });

/** Media features that should match in the current test, e.g. 'reduce' or 'max-width: 1023px'. */
export const matching = new Set<string>();
window.matchMedia = ((query: string) => ({ ...media(query), matches: [...matching].some((m) => query.includes(m)) })) as unknown as typeof window.matchMedia;

window.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
} as unknown as typeof IntersectionObserver;
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
window.scrollTo = vi.fn();
Element.prototype.scrollIntoView = vi.fn();
Element.prototype.animate = vi.fn(() => ({ cancel() {}, finished: Promise.resolve() })) as unknown as Element['animate'];
Element.prototype.getAnimations = () => [];
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
Object.defineProperty(document, 'fonts', { configurable: true, value: { load: async () => [], ready: Promise.resolve(), addEventListener() {}, removeEventListener() {} } });

afterEach(() => {
  cleanup();
  matching.clear();
});
