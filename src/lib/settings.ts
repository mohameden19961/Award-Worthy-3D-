import { isChoice, type Choice } from './quality';

/** Preferences kept on this device. Nothing here leaves the browser. */
export interface Settings {
  quality: Choice;
  /** Single-key shortcuts in the labs. Some speech and switch controls trigger them by accident. */
  shortcuts: boolean;
}

const KEY = 'gravity-lab:settings';
const DEFAULTS: Settings = { quality: 'auto', shortcuts: true };

/** Reads what was saved, ignoring anything missing, outdated or tampered with. */
export function parseSettings(text: string | null): Settings {
  try {
    const saved: unknown = JSON.parse(text ?? '');
    if (typeof saved !== 'object' || saved === null) return DEFAULTS;
    const { quality, shortcuts } = saved as Record<string, unknown>;
    return {
      quality: isChoice(quality) ? quality : DEFAULTS.quality,
      shortcuts: typeof shortcuts === 'boolean' ? shortcuts : DEFAULTS.shortcuts,
    };
  } catch {
    return DEFAULTS;
  }
}

// Storage throws in some private modes. Settings then last until the tab closes.
export const loadSettings = (): Settings => {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return DEFAULTS;
  }
};

export const saveSettings = (settings: Settings) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Kept in memory only.
  }
};
