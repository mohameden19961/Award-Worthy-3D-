import { useEffect, useRef } from 'react';
import { useApp } from '@/store/app';

type Bindings = Record<string, (event: KeyboardEvent) => void>;

const TYPING = 'input:not([type="range"], [type="radio"], [type="checkbox"]), textarea, select, [contenteditable]';
/** Keys that belong to the focused control itself. */
const OWNED: ReadonlyArray<[control: string, keys: string[]]> = [
  ['button, a', [' ', 'enter']],
  ['[type="radio"], [type="checkbox"]', [' ', 'enter', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown']],
  ['[type="range"]', ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'home', 'end', 'pageup', 'pagedown']],
];

/**
 * Page-level shortcuts for the labs. Keys are matched on `event.key` in lower case.
 * Typing in a field never triggers them, and a focused control keeps the keys it uses itself.
 * The visitor can switch them off; Escape always works.
 */
export function useHotkeys(bindings: Bindings) {
  const enabled = useApp((s) => s.shortcuts);
  const latest = useRef(bindings);
  useEffect(() => {
    latest.current = bindings;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (!enabled && key !== 'escape') return;
      const target = event.target instanceof Element ? event.target : document.body;
      if (target.closest(TYPING) || OWNED.some(([control, keys]) => keys.includes(key) && target.closest(control))) return;
      const handler = latest.current[key];
      if (handler) {
        event.preventDefault();
        handler(event);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
