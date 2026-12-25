/**
 * Turns irregular frames into a regular physics clock.
 *
 * The engine always advances by the same step, so the same input gives the same motion on
 * every display. Time that does not fill a whole step is carried over, and `alpha` says how
 * far the picture should stand between the last two states.
 */
export interface Ticks {
  /** Whole steps to run now. */
  steps: number;
  /** 0 is the state before the last step, 1 the state after it. */
  alpha: number;
}

/** Longest frame that is still simulated in full. After a longer one, time is dropped, not chased. */
export const LONGEST_FRAME = 1 / 15;

export class PhysicsClock {
  private debt = 0;

  advance(delta: number, step: number, timeScale = 1): Ticks {
    if (!(delta > 0) || !(timeScale > 0)) return { steps: 0, alpha: this.debt / step };
    this.debt += Math.min(delta, LONGEST_FRAME) * timeScale;
    // A frame that ends a hair before a step should still count it.
    const steps = Math.floor(this.debt / step + 1e-6);
    this.debt = Math.max(0, this.debt - steps * step);
    return { steps, alpha: Math.min(1, this.debt / step) };
  }

  /** Forgets time that could not be simulated, so a slow device runs in slow motion instead of falling behind. */
  drop() {
    this.debt = 0;
  }
}
