import { create } from 'zustand';
import { Governor, type FrameReport } from '@/lib/governor';
import { BUDGETS, profileDevice, requestedTier, type Choice, type QualityBudget, type Tier } from '@/lib/quality';
import { loadSettings, saveSettings } from '@/lib/settings';

interface AppState {
  /** False while the loading screen is up. Entrance animations wait for it. */
  ready: boolean;
  webgl: boolean;
  /** Drawn by the processor, so slow whatever the settings. */
  software: boolean;
  /** What the visitor asked for. */
  quality: Choice;
  /** What is in use. */
  tier: Tier;
  budget: QualityBudget;
  /** The last measurement, taken while a scene is on screen. */
  frames: FrameReport | null;
  shortcuts: boolean;
  /** Asked for less motion on this site. The system's own setting is separate. */
  calm: boolean;
  sound: boolean;
  /** The small-screen menu covers the page. */
  menuOpen: boolean;
  setReady: () => void;
  setQuality: (quality: Choice) => void;
  setShortcuts: (on: boolean) => void;
  setCalm: (on: boolean) => void;
  toggleSound: () => void;
  setMenu: (open: boolean) => void;
}

const device = profileDevice();
const saved = loadSettings();
const quality = requestedTier(window.location.search) ?? saved.quality;
const tier = quality === 'auto' ? device.start : quality;
const governor = new Governor(device.ceiling);
/** The tier automatic quality has settled on, kept while a fixed one is chosen. */
let learned = device.start;

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  webgl: device.webgl,
  software: device.software,
  quality,
  tier,
  budget: BUDGETS[tier],
  frames: null,
  shortcuts: saved.shortcuts,
  calm: saved.calm,
  sound: false,
  menuOpen: false,
  setReady: () => set({ ready: true }),
  setQuality: (next) => {
    const to = next === 'auto' ? learned : next;
    governor.settle();
    set({ quality: next, tier: to, budget: BUDGETS[to], frames: null });
    saveSettings({ ...loadSettings(), quality: next });
  },
  setShortcuts: (shortcuts) => {
    set({ shortcuts });
    saveSettings({ ...loadSettings(), shortcuts });
  },
  setCalm: (calm) => {
    set({ calm });
    saveSettings({ ...loadSettings(), calm });
  },
  toggleSound: () => set({ sound: !get().sound }),
  setMenu: (menuOpen) => set({ menuOpen }),
}));

let lastFrame = 0;

/** A new scene is starting, so the next few seconds say nothing about the device. */
export const sceneStarted = () => governor.settle();

/**
 * Called by every live canvas on every frame. Two canvases in the same frame count once,
 * because the browser gives both the same timestamp.
 */
export function measureFrame(now: number) {
  const delta = (now - lastFrame) / 1000;
  if (delta <= 0) return;
  lastFrame = now;
  const state = useApp.getState();
  const before = governor.report;
  const next = governor.frame(delta, state.tier, state.quality === 'auto');
  if (governor.report !== before) useApp.setState({ frames: governor.report });
  if (next !== state.tier) {
    learned = next;
    useApp.setState({ tier: next, budget: BUDGETS[next] });
  }
}
