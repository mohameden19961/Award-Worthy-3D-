import { useCallback, useSyncExternalStore } from 'react';
import { useApp } from '@/store/app';

export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

const REDUCE = '(prefers-reduced-motion: reduce)';

/** Less motion, asked for in the system or in this site's settings. */
export function useReducedMotion() {
  const system = useMediaQuery(REDUCE);
  return useApp((s) => s.calm) || system;
}
/** The same outside React. */
export const lessMotion = () => useApp.getState().calm || window.matchMedia(REDUCE).matches;

/** Multiplies the clock of anything that moves by itself. Still when less motion is wanted. */
export const useAmbient = () => (useReducedMotion() ? 0 : 1);
export const useIsMobile = () => useMediaQuery('(max-width: 767px)');
export const useIsCompact = () => useMediaQuery('(max-width: 1023px)');
export const useFinePointer = () => useMediaQuery('(hover: hover) and (pointer: fine)');
