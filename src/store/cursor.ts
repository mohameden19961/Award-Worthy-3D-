import { create } from 'zustand';

export type CursorMode = 'hidden' | 'look' | 'grab' | 'drag' | 'place' | 'select';

interface CursorState {
  mode: CursorMode;
  label: string;
  set: (mode: CursorMode, label?: string) => void;
}

/** What the pointer can do right now, as reported by the scene underneath it. */
export const useCursor = create<CursorState>((set, get) => ({
  mode: 'hidden',
  label: '',
  set: (mode, label = '') => {
    if (get().mode !== mode || get().label !== label) set({ mode, label });
  },
}));
