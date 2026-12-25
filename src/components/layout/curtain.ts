import { gsap } from 'gsap';

// GSAP stretches time when frames take over half a second. The curtain would then keep a slow
// device covered for many seconds, so it skips ahead instead.
gsap.ticker.lagSmoothing(0);

type Shape = SVGPathElement | null;

/** Draws the sheet with its lower edge at `y`, sagging by `sag`, in per cent of the window. */
function drawSheet(sheet: Shape, hem: Shape, y: number, sag: number, entering: boolean) {
  const curve = `${y} Q 50 ${y + sag * 2} 0 ${y}`;
  sheet?.setAttribute('d', entering ? `M 0 -30 H 100 V ${curve} Z` : `M 0 130 H 100 V ${curve} Z`);
  hem?.setAttribute('d', `M 100 ${curve}`);
}

/** The sheet falls over the page. */
export async function cover(el: HTMLElement, sheet: Shape, hem: Shape) {
  const state = { y: -6, sag: 0 };
  const label = el.querySelector('[data-curtain-label]');
  el.style.visibility = 'visible';
  drawSheet(sheet, hem, state.y, state.sag, true);
  await gsap
    .timeline({ onUpdate: () => drawSheet(sheet, hem, state.y, state.sag, true) })
    .to(state, { y: 118, duration: 0.62, ease: 'power2.in' })
    .to(state, { sag: 11, duration: 0.34, ease: 'sine.out' }, 0)
    .to(state, { sag: 0, duration: 0.28, ease: 'sine.in' }, 0.34)
    .fromTo(label, { yPercent: -130 }, { yPercent: 0, duration: 0.5, ease: 'power3.out' }, 0.4);
}

/** It keeps falling, out of the bottom. */
export async function reveal(el: HTMLElement, sheet: Shape, hem: Shape) {
  const state = { y: -22, sag: 0 };
  await gsap
    .timeline({ onUpdate: () => drawSheet(sheet, hem, state.y, state.sag, false) })
    .to(el.querySelector('[data-curtain-label]'), { yPercent: 130, duration: 0.42, ease: 'power2.in' }, 0)
    .to(state, { y: 124, duration: 0.7, ease: 'power2.in' }, 0.1)
    .to(state, { sag: 10, duration: 0.4, ease: 'sine.out' }, 0.1)
    .to(state, { sag: 2, duration: 0.3, ease: 'sine.in' }, 0.5);
}
