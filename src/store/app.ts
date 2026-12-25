import { create } from 'zustand';
import { BUDGETS, profileDevice, type QualityBudget, type Tier } from '@/lib/quality';

interface AppState {
  /** False while the loading screen is up. Entrance animations wait for it. */
  ready: boolean;
  webgl: boolean;
  tier: Tier;
  budget: QualityBudget;
  sound: boolean;
  setReady: () => void;
  toggleSound: () => void;
  /** Called by the frame-rate monitor when a device cannot keep up. */
  stepDown: () => void;
}

const device = profileDevice();

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  webgl: device.webgl,
  tier: device.tier,
  budget: BUDGETS[device.tier],
  sound: false,
  setReady: () => set({ ready: true }),
  toggleSound: () => set({ sound: !get().sound }),
  stepDown: () => {
    const next: Record<Tier, Tier> = { high: 'medium', medium: 'low', low: 'low' };
    const tier = next[get().tier];
    if (tier !== get().tier) set({ tier, budget: BUDGETS[tier] });
  },
}));
