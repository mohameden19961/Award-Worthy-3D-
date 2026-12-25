import { useEffect, useRef } from 'react';

type Bindings = Record<string, (event: KeyboardEvent) => void>;

/**
 * Page-level shortcuts for the labs. Keys are matched on `event.key` in lower case.
 * Typing in a field, or pressing Space on a focused button, never triggers them.
 */
export function useHotkeys(bindings: Bindings) {
  const latest = useRef(bindings);
  useEffect(() => {
    latest.current = bindings;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : document.body;
      const key = event.key.toLowerCase();
      if (target.closest('input, textarea, select, [contenteditable]')) return;
      if ((key === ' ' || key === 'enter') && target.closest('button, a, [role="radio"], [role="switch"]')) return;
      const handler = latest.current[key];
      if (handler) {
        event.preventDefault();
        handler(event);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
