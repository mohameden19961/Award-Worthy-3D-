/*
 * Brings the site back when one of the files it starts with is missing. In that case src/lib/recover.ts,
 * which does the same for everything loaded later, never runs. This file is not under /assets/, so
 * browsers check it on every visit and cannot get stuck on a bad copy.
 */
(() => {
  const KEY = 'gravity-lab:reloaded';
  let trying = false;

  /** Replaces what is broken in the browser's cache, then reloads. */
  const refresh = async () => {
    const linked = [...document.querySelectorAll('link[href], script[src]')].map((el) => el.href || el.src);
    const fetched = performance.getEntriesByType('resource').map((entry) => entry.name);
    const files = new Set([...linked, ...fetched].filter((url) => url.startsWith(`${location.origin}/`) && url.includes('/assets/')));
    const all = [...files].map(async (url) => {
      const kept = await fetch(url, { cache: 'force-cache' });
      await (kept.ok ? kept : await fetch(url, { cache: 'reload' })).arrayBuffer();
    });
    await Promise.race([Promise.allSettled(all), new Promise((resolve) => setTimeout(resolve, 15000))]);
    location.reload();
  };

  const explain = () => {
    const root = document.getElementById('root');
    if (!root || root.childElementCount) return;
    const text = document.createElement('p');
    const button = document.createElement('button');
    text.className = 'no-script';
    text.setAttribute('role', 'alert');
    text.textContent = 'GRAVITY LAB didn’t load. The connection may have dropped, or the site is being updated. ';
    button.textContent = 'Reload the page';
    button.onclick = refresh;
    text.append(button);
    root.append(text);
  };

  const recover = () => {
    if (trying) return;
    trying = true;
    try {
      const last = Number(sessionStorage.getItem(KEY));
      if (last && Date.now() - last < 60000) return explain();
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return explain(); // Without a record, reloading could go on for ever.
    }
    refresh();
  };

  /** Browsers differ: a style sheet that failed is absent, empty, or refuses to be read. */
  const failed = (link) => {
    try {
      return !link.sheet.cssRules.length;
    } catch {
      return true;
    }
  };

  // Deferred scripts run in order, once the style sheets have arrived or failed.
  if ([...document.querySelectorAll('link[rel="stylesheet"]')].some(failed)) recover();
  window.addEventListener('error', ({ target }) => target?.type === 'module' && recover(), true);
})();
