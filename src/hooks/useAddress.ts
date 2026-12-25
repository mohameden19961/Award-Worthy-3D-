import { useEffect } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Mirrors a page's main choices into its address, so refreshing, bookmarking and sharing all
 * come back to the same experiment. `undefined` stands for the default and is left out.
 * Entries are replaced, never pushed, so Back still leaves the page.
 */
export function useAddress(values: Record<string, string | undefined>) {
  const [params, setParams] = useSearchParams();
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) next.delete(key);
    else next.set(key, value);
  }
  const now = params.toString();
  const wanted = next.toString();
  useEffect(() => {
    if (wanted === now) return;
    // Wait for a slider to settle: browsers limit how often an address may change.
    const id = window.setTimeout(() => setParams(new URLSearchParams(wanted), { replace: true }), 350);
    return () => window.clearTimeout(id);
  }, [wanted, now, setParams]);
}
