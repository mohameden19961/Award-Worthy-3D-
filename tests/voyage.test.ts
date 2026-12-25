import { describe, expect, it } from 'vitest';
import { answer, END, exposures, FALL, finish, height, HOLD, LANDING, look, MAST, sail, setSail, SPEED, tryAgain, type Voyage } from '@/components/about/voyage';

const FRAME = 1 / 60;
/** Where things are in the picture, in metres. */
const picture = (s: Voyage) => {
  const { camera, ball, lean } = look(s);
  return { ship: s.ship - camera, ball, lean };
};
/** Plays frames and returns the biggest step anything takes in one of them. */
const play = (s: Voyage, seconds: number, aboard = false) => {
  const most = { ship: 0, ball: 0, lean: 0, turn: 0 };
  let last = picture(s);
  let speed: number | null = null;
  for (let i = 0; i < seconds / FRAME; i++) {
    sail(s, FRAME, aboard);
    const next = picture(s);
    const step = next.ship - last.ship;
    if (speed !== null) most.turn = Math.max(most.turn, Math.abs(step - speed));
    speed = step;
    for (const key of ['ship', 'ball', 'lean'] as const) most[key] = Math.max(most[key], Math.abs(next[key] - last[key]));
    last = next;
  }
  return most;
};

describe('Galileo’s ship', () => {
  it('drops the ball as gravity says, and it comes to rest on the deck', () => {
    expect(height(HOLD + FALL / 2)).toBeCloseTo(MAST * 0.75, 10);
    expect(height(LANDING)).toBeCloseTo(0, 6);
    expect(Math.max(...Array.from({ length: 200 }, (_, i) => height(LANDING, i * 0.005)))).toBeLessThan(0.7);
    expect(height(END, 1)).toBe(0);
  });

  it('never jumps, whatever the visitor does', () => {
    const s = setSail();
    play(s, 3);
    const steps: Array<[string, () => void, number, boolean]> = [
      ['answer', () => answer(s), 6, false],
      ['from the deck', () => {}, 2, true],
      ['from the shore', () => {}, 2, false],
      ['again', () => tryAgain(s), 0.2, false],
      ['a quick second answer', () => answer(s), 6, false],
      ['from the deck, straight into another try', () => {}, 0.3, true],
      ['another try', () => tryAgain(s), 3, false],
    ];
    for (const [name, act, seconds, aboard] of steps) {
      const before = picture(s);
      act();
      const after = picture(s);
      expect(after.ship, `${name}: ship`).toBeCloseTo(before.ship, 6);
      expect(after.ball, `${name}: ball`).toBeCloseTo(before.ball, 6);
      const most = play(s, seconds, aboard);
      expect(most.ship, `${name}: ship`).toBeLessThan(0.6); // The picture is 34 m wide.
      expect(most.ball, `${name}: ball`).toBeLessThan(0.85); // A fall from the mast ends at 19 m/s.
      expect(most.lean, `${name}: lean`).toBeLessThan(0.002);
    }
  });

  it('moves off and comes to rest gently', () => {
    const s = setSail();
    play(s, 1);
    answer(s);
    // Full speed is 0.1 m a frame. No frame changes it by more than a tenth of that.
    expect(play(s, 6).turn).toBeLessThan((SPEED * FRAME) / 10);
    expect(s.t).toBe(END);
    // The same when the point of view changes and when a new try begins.
    expect(play(s, 3, true).turn).toBeLessThan(0.05);
    expect(play(s, 3).turn).toBeLessThan(0.05);
    tryAgain(s);
    expect(play(s, 3).turn).toBeLessThan(0.15);
  });

  it('hangs the exposures on a curve from the shore, and on one line from the deck', () => {
    const s = setSail();
    answer(s);
    play(s, 6);
    const shore = exposures(s);
    expect(shore.length).toBe(12);
    expect(shore[5].x - shore[4].x).toBeCloseTo(shore[1].x - shore[0].x, 9);
    play(s, 6, true);
    for (const { x } of exposures(s)) expect(x).toBeCloseTo(s.ship, 3);
  });

  it('shows the finished picture at once to people who asked for less motion', () => {
    const s = setSail();
    answer(s);
    finish(s, false);
    expect(picture(s)).toMatchObject({ ball: 0, lean: 0 });
    expect(exposures(s)).toHaveLength(12);
    tryAgain(s);
    finish(s, false);
    expect(picture(s)).toEqual({ ship: 0, ball: MAST, lean: 0 });
    expect(exposures(s)).toHaveLength(0);
  });
});
