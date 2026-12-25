import { TIERS, type Tier } from './quality';

/** One and a half seconds of frames, summed up. */
export interface FrameReport {
  fps: number;
  /** Share of frames that took more than twice the 60 Hz budget. */
  late: number;
}

const WARM_UP = 2.5;
const WINDOW = 1.5;
/** A longer gap is a hidden tab or a shader being compiled, not a slow device. */
const GAP = 0.4;
const LATE = 1 / 30;
const SLOW_FPS = 48;
const LATE_SHARE = 0.2;
const COMFORT_FPS = 57;
/** Comfortable windows in a row before trying the next tier up: twelve seconds. */
const PATIENCE = 8;

const above = (tier: Tier): Tier | undefined => TIERS[TIERS.indexOf(tier) + 1];
const below = (tier: Tier): Tier | undefined => TIERS[TIERS.indexOf(tier) - 1];

/**
 * Watches frame times and moves between quality tiers.
 *
 * It steps down after two slow windows in a row, so a single hiccup changes nothing. It steps
 * up only after a long comfortable stretch, and never returns to a tier that was too slow, so
 * quality cannot swing back and forth.
 */
export class Governor {
  report: FrameReport | null = null;
  private age = 0;
  private time = 0;
  private frames = 0;
  private late = 0;
  private slow = 0;
  private calm = 0;
  private ceiling: Tier;

  constructor(ceiling: Tier) {
    this.ceiling = ceiling;
  }

  /** Call when a scene starts. Its first seconds include work that never repeats. */
  settle() {
    this.age = this.time = this.frames = this.late = this.slow = this.calm = 0;
  }

  /** Feeds one frame, `delta` in seconds. Returns the tier to use from now on. */
  frame(delta: number, tier: Tier, adapt = true): Tier {
    if (!(delta > 0) || delta > GAP) return tier;
    this.age += delta;
    if (this.age < WARM_UP) return tier;
    this.time += delta;
    this.frames += 1;
    if (delta > LATE) this.late += 1;
    if (this.time < WINDOW) return tier;

    const report = { fps: this.frames / this.time, late: this.late / this.frames };
    this.report = report;
    this.time = this.frames = this.late = 0;
    if (!adapt) return tier;

    const bad = report.fps < SLOW_FPS || report.late > LATE_SHARE;
    this.slow = bad ? this.slow + 1 : 0;
    this.calm = report.fps >= COMFORT_FPS && report.late < 0.02 ? this.calm + 1 : 0;

    const lower = below(tier);
    if (this.slow >= 2 && lower) {
      this.ceiling = lower;
      this.settle();
      return lower;
    }
    const higher = above(tier);
    if (this.calm >= PATIENCE && higher && TIERS.indexOf(higher) <= TIERS.indexOf(this.ceiling)) {
      this.settle();
      return higher;
    }
    return tier;
  }
}
