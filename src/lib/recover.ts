/**
 * Each release renames the page files. A tab opened before a release asks for names that no
 * longer exist, and the only cure is a fresh copy of the page. These helpers do that once,
 * by themselves, instead of asking the visitor to.
 */

/** True when an error means that a piece of the site could not be fetched. Every browser words it differently. */
export const isMissingFile = (error: unknown) =>
  /dynamically imported module|importing a module script failed|unable to preload css|failed to load module script|physics engine file is missing/i.test(error instanceof Error ? error.message : String(error));

const KEY = 'gravity-lab:reloaded';
/** A second failure within this time is not a stale tab, so reloading again would loop. */
const COOL_DOWN = 60_000;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Records a reload and says whether it may go ahead. */
export function mayReload(store: Store | null, now: number): boolean {
  if (!store) return false;
  try {
    const last = Number(store.getItem(KEY));
    if (last && now - last < COOL_DOWN) return false;
    store.setItem(KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

const session = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null; // Storage is blocked. Without a record, a loop could not be stopped.
  }
};

/** Long enough for a slow line, short enough that nobody thinks the button is broken. */
const PATIENCE = 15_000;

/** Every file of the site that this page has asked for so far. */
const siteFiles = () => {
  const linked = [...document.querySelectorAll<HTMLLinkElement>('link[href]')].map((link) => link.href);
  const fetched = performance.getEntriesByType('resource').map((entry) => entry.name);
  return new Set([...linked, ...fetched].filter((url) => url.startsWith(`${window.location.origin}/`) && url.includes('/assets/')));
};

/**
 * The server tells browsers to keep these files for a year, and it says the same when it answers
 * "not found". A file that was missing once would stay missing here, reload after reload. So each
 * one is checked, and those that failed are asked for again past the browser's cache.
 */
export async function refreshFiles(files: Iterable<string>, get: typeof fetch = fetch) {
  const refresh = async (url: string) => {
    const kept = await get(url, { cache: 'force-cache' });
    const file = kept.ok ? kept : await get(url, { cache: 'reload' });
    await file.arrayBuffer(); // The cache only keeps an answer that was read to the end.
  };
  await Promise.allSettled([...files].map(refresh));
}

/** Replaces what is broken in the browser's cache, then reloads. */
export async function reloadFresh() {
  await Promise.race([refreshFiles(siteFiles()), new Promise((resolve) => setTimeout(resolve, PATIENCE))]);
  window.location.reload();
}

/** Reloads if the error is a stale file and the browser is online. Returns whether it will. */
export function reloadIfStale(error: unknown): boolean {
  if (!isMissingFile(error) || !navigator.onLine || !mayReload(session(), Date.now())) return false;
  void reloadFresh();
  return true;
}
