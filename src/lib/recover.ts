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

/** Reloads if the error is a stale file and the browser is online. Returns whether it did. */
export function reloadIfStale(error: unknown): boolean {
  if (!isMissingFile(error) || !navigator.onLine || !mayReload(session(), Date.now())) return false;
  window.location.reload();
  return true;
}
