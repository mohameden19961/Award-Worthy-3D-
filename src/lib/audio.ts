import { useApp } from '@/store/app';

let context: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let lastHit = 0;

function engine() {
  if (!context) {
    context = new AudioContext();
    noise = context.createBuffer(1, context.sampleRate * 0.1, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  if (context.state === 'suspended') void context.resume();
  return context;
}

/**
 * A synthesised knock. Heavier bodies ring lower, harder hits ring louder.
 * Silent unless the visitor has switched impact sounds on.
 */
export function playImpact(strength: number, mass: number) {
  if (!useApp.getState().sound || strength < 0.04) return;
  const now = performance.now();
  if (now - lastHit < 28) return;
  lastHit = now;

  const ctx = engine();
  const t = ctx.currentTime;
  const level = Math.min(0.35, strength * 0.35);
  const pitch = 920 / Math.cbrt(Math.max(0.05, mass));

  const out = ctx.createGain();
  out.gain.setValueAtTime(level, t);
  out.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  out.connect(ctx.destination);

  for (const [ratio, gain] of [[1, 1], [2.71, 0.35]] as const) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(pitch * ratio, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * ratio * 0.86, t + 0.2);
    g.gain.value = gain;
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  const click = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  click.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = pitch * 3;
  click.connect(filter).connect(out);
  click.start(t);
}
