# GRAVITY LAB

**An interactive physics laboratory that runs in the browser.** Drop spheres on five worlds, collide steel balls, launch planets into orbit, and compare nine celestial objects by the strength of their gravity.

[Open the live site](https://gravity-lab-swart.vercel.app) · A project by [mohameden19961](https://github.com/mohameden19961)

<p align="center">
  <a href="https://gravity-lab-swart.vercel.app">
    <img src="docs/poster.jpg" width="480" alt="Gravity Lab poster: a black hole bends the letters of the name around it. The universe is your playground. Bend gravity, smash spheres, launch probes, in your browser.">
  </a>
</p>

## Video tour

[![A guide in a violet jacket launches a copper sphere into a rack of steel balls, in the Collision Theory laboratory](docs/video.jpg)](https://github.com/mohameden19961/Award-Worthy-3D-/releases/tag/video-1)

The whole site in six minutes, in English with captions: a prediction to make first, the three laboratories, the Universe page and the history behind them.

Download: [720p, 16 MB](https://github.com/mohameden19961/Award-Worthy-3D-/releases/download/video-1/gravity-lab-explained-720p.mp4) · [1080p, 73 MB](https://github.com/mohameden19961/Award-Worthy-3D-/releases/download/video-1/gravity-lab-explained.mp4) · [captions](https://github.com/mohameden19961/Award-Worthy-3D-/releases/download/video-1/captions-en.srt)

## Contents

- [Overview](#overview)
- [The physics](#the-physics)
- [Numerical method](#numerical-method)
- [Validation](#validation)
- [Architecture](#architecture)
- [Installation](#installation)
- [Development](#development)
- [Production build](#production-build)
- [Testing](#testing)
- [Performance configuration](#performance-configuration)
- [Known limitations](#known-limitations)
- [Project reports](#project-reports)
- [Credits](#credits)

## Overview

![The Gravity Lab homepage](public/og.jpg)

Gravity Lab lets you learn mechanics by experiment. Each laboratory is a live simulation: you change a mass, a speed or a law, and the outcome is computed on the spot by a rigid-body engine. Nothing is a recorded animation.

| Page | Question it explores | What you control |
| --- | --- | --- |
| **Gravity Field**<br>`/experiments/gravity` | Do heavy things fall faster? | World, gravity, mass, throws |
| **Collision Theory**<br>`/experiments/collision` | What survives an impact? | Restitution, friction, launch speed, size, mass |
| **Orbital Mechanics**<br>`/experiments/orbits` | Why does the Moon not fall down? | Orbital speed, the star's pull, probes, mutual attraction |
| **Universe**<br>`/universe` | How strong can gravity get? | Nine objects, from the Moon to a galaxy |

The other pages are the homepage, an index of ten ready-made experiments (`/experiments`), an About page and a contact form.

## The physics

Units are SI unless stated. The force laws, orbit predictions and energy account are in [`src/physics`](src/physics). Contacts, restitution and friction are solved by the [Rapier](https://rapier.rs) engine.

### Gravity Field

![Spheres sinking into a lattice that shows the strength of gravity](public/renders/lattice.webp)

**Falling with air resistance.** Each sphere feels its weight and a quadratic drag force, with drag coefficient $`C_d = 0.47`$ (a smooth sphere) and cross-section $`A = \pi r^2`$:

```math
m\,\dot{\mathbf v} = m\,\mathbf g - \tfrac12\,\rho\,C_d A\,\lVert\mathbf v\rVert\,\mathbf v
\qquad\Rightarrow\qquad
v_t = \sqrt{\frac{2mg}{\rho\,C_d A}}
```

All spheres share one density, so their terminal velocity grows as $`m^{1/6}`$. On Earth a heavy sphere wins a long drop. On the Moon there is no air, and all of them land together.

| World | Gravity (m/s²) | Air density (kg/m³) |
| --- | ---: | ---: |
| Earth | 9.81 | 1.225 |
| Moon | 1.62 | 0 |
| Mars | 3.71 | 0.020 |
| Jupiter, at the 1 bar level | 24.79 | 0.16 |
| Deep space | none; spheres attract each other | 0 |

**Mutual attraction.** In deep space, every pair of spheres attracts. A softening length $`\varepsilon = 0.6`$ m keeps the force finite when two bodies touch. Both bodies of a pair use the same one, so Newton's third law holds at every distance:

```math
\mathbf F_{ij} = G\,m_i m_j\,\frac{\mathbf r_j - \mathbf r_i}{\left(\lVert\mathbf r_j - \mathbf r_i\rVert^2 + \varepsilon^2\right)^{3/2}}
```

Forces are applied in equal and opposite pairs, so they always sum to zero.

### Collision Theory

![A copper sphere breaking a rack of steel balls, with trails showing each path](public/renders/break.webp)

**Restitution.** The coefficient $`e`$ is the share of the approach speed that remains after a head-on impact. Momentum is conserved for every value of $`e`$. Kinetic energy is conserved only when $`e = 1`$:

```math
\begin{aligned}
m_1 v_1' + m_2 v_2' &= m_1 v_1 + m_2 v_2 \\
v_2' - v_1' &= e\,(v_1 - v_2) \\
E_{\text{lost}} &= \frac12\,\frac{m_1 m_2}{m_1 + m_2}\,(1 - e^2)\,(v_1 - v_2)^2
\end{aligned}
```

A ball dropped from height $`h`$ therefore rises to $`e^2 h`$, then $`e^4 h`$, and so on. A block sliding at speed $`v`$ stops after $`v^2 / 2\mu g`$.

**Where the energy goes.** The chart follows energy of motion (travel and spin), energy of height, and heat. Heat is whatever leaves the first two while nobody is touching anything.

### Orbital Mechanics

![Planets circling a star, with their predicted paths drawn as thin lines](public/renders/orbits.webp)

**Attraction.** Each planet is a free body pulled toward the star by an inverse-square force. The lab measures distance in star radii and uses $`\mu = GM = 40`$ star radii³/s².

```math
\ddot{\mathbf r} = -\frac{\mu}{r^3}\,\mathbf r,
\qquad
v_{\text{circular}} = \sqrt{\frac{\mu}{r}},
\qquad
v_{\text{escape}} = \sqrt2\;v_{\text{circular}}
```

**Predicted path.** The thin line ahead of each planet does not come from the simulation. It is computed separately from the planet's current position and velocity, and it stays still only while the simulation agrees with it. With $`E`$ the energy per unit of mass, $`a`$ the semi-major axis, $`\mathbf e`$ the eccentricity vector and $`T`$ the period:

```math
\begin{aligned}
E &= \frac{v^2}{2} - \frac{\mu}{r} &\qquad a &= -\frac{\mu}{2E} \\
\mathbf e &= \frac{\mathbf v \times (\mathbf r \times \mathbf v)}{\mu} - \frac{\mathbf r}{r} &\qquad T &= 2\pi\sqrt{\frac{a^3}{\mu}}
\end{aligned}
```

If you launch a body sideways at $`k`$ times the circular speed, its eccentricity is $`e = \lvert k^2 - 1\rvert`$: a circle at $`k = 1`$, an ellipse below $`\sqrt2`$, and an escape from $`\sqrt2`$ upward. The equal-areas view shows Kepler's second law.

### Universe

![Nine celestial objects arranged in order of surface gravity](public/renders/universe.webp)

Each figure is derived in [`src/data/universe.ts`](src/data/universe.ts) from the object's mass and radius, using $`g = GM/R^2`$, $`v_{\text{escape}} = \sqrt{2GM/R}`$ and $`t_{1\,\text{m}} = \sqrt{2/g}`$.

| Object | Surface gravity (m/s²) | Escape velocity (km/s) | Time to fall 1 m |
| --- | ---: | ---: | ---: |
| Moon | 1.62 | 2.38 | 1.11 s |
| Earth | 9.80 | 11.2 | 0.45 s |
| Saturn | 10.4 | 35.5 | 0.44 s |
| Jupiter | 24.8 | 59.5 | 0.28 s |
| Sun | 274 | 618 | 85 ms |
| Sirius B, white dwarf | 4.3 × 10⁶ | 6,900 | 0.69 ms |
| Vela Pulsar, neutron star | 1.3 × 10¹² | 176,000 | 1.2 µs |
| Sagittarius A*, black hole | no surface | speed of light | – |
| Andromeda, galaxy | no surface | varies with place | – |

**Light around the black hole.** The [shader](src/shaders/blackhole.ts) traces each ray of light around a non-rotating (Schwarzschild) black hole. With distances in units of the horizon radius $`r_s`$ and $`h = \lVert\mathbf x \times \dot{\mathbf x}\rVert`$ constant along a ray:

```math
\ddot{\mathbf x} = -\frac32\,h^2\,\frac{\mathbf x}{\lVert\mathbf x\rVert^5}
```

This is why the far side of the disk appears above and below the shadow. The disk also shows the Doppler effect and gravitational redshift. Rays take 48, 80, 110 or 140 steps, depending on the quality level.

## Numerical method

**Fixed time step.** Rapier advances in steps of 1/240 s with six solver iterations, whatever the screen's refresh rate and the quality level. Steps are taken one at a time, because the engine reports contacts only after each call and a fast bounce could otherwise be missed. Stepping may use at most 10 ms of a frame, so a slow device runs in slow motion instead of becoming unstable.

**Drawing between steps.** Screens and steps do not line up. Every body is drawn between its last two states, by position and rotation, so motion is smooth at 60 or 144 Hz and in slow motion.

**External forces.** Drag, mutual attraction and the star's pull are applied as impulses $`\mathbf F\,\Delta t`$ before every step. With the engine's own order of operations this is the leapfrog method, whose error in orbital energy swings within a narrow band instead of growing. Its velocities belong half a step before its positions, so orbits store them that way and correct them whenever they are read:

```math
\mathbf v_{n+1/2} = \mathbf v_{n-1/2} + \mathbf a(\mathbf r_n)\,\Delta t,
\qquad
\mathbf r_{n+1} = \mathbf r_n + \mathbf v_{n+1/2}\,\Delta t
```

**Safeguards.** A body that leaves the laboratory, or whose state stops being a number, is put back and a message says so. Throws and pushes are limited to 22 m/s, far below the speed at which the smallest sphere could pass through the floor in one step. The [tests of the extremes](tests/extremes.test.ts) run the engine at the limits of the controls.

**Energy bookkeeping.** The solver updates speed before position, so $`\tfrac12 m v^2 + mgy`$ drifts slightly even in free fall. The energy account measures height half a substep $`\delta`$ earlier, which removes that drift from the heat reading:

```math
E_{\text{height}} = m g \left(y - \tfrac12\,\delta\,v_y - y_{\text{rest}}\right)
```

Over a two-second fall of a 2 kg sphere, the error drops from 0.13 J to 0.0004 J, out of 385 J.

**Your hand is a force.** In [`Hand.tsx`](src/components/three/Hand.tsx), dragging never teleports an object. The pointer is one end of a critically damped spring ($`\omega = 14`$ rad/s) whose strength is limited:

```math
\mathbf F = m\left[\omega^2(\mathbf x_{\text{pointer}} - \mathbf x) - 2\omega\,\mathbf v\right],
\qquad \lVert\mathbf F\rVert \le F_{\max}
```

Heavy objects lag behind the pointer, light ones follow it closely, and a throw keeps the speed you gave it.

**Kepler's equation.** The small orbit previews on the homepage and the experiments index run without the engine. They place each planet by solving $`M = E - e\sin E`$ with Newton's method, started from the far end of the orbit when $`e \ge 0.8`$ so that it also converges on long, thin ellipses.

## Validation

The engine was compared with exact solutions, at 240 steps per second and without a screen.

| Experiment | Theory | Simulation |
| --- | ---: | ---: |
| 9 m fall on the Moon, any mass | 3.333 s | 3.333 s |
| 9 m fall in Earth's air, 1 kg | 1.601 s | 1.604 s |
| 9 m fall in Earth's air, 20 kg | 1.444 s | 1.446 s |
| 3 kg at 5 m/s into 1 kg at rest, $`e = 0.5`$: final speeds | 3.125 and 5.625 m/s | 3.125 and 5.625 m/s |
| Rebound after a 4 m drop, $`e = 0.7`$ | 1.96 m | 1.97 m |
| Slide from 4 m/s, $`\mu = 0.4`$ | 2.039 m | 2.038 m |
| Farthest point of an orbit launched at 1.15 × circular speed | 9.760 radii | 9.760 radii |
| Distance from the start after one period of that orbit | 0 | 0.006 radii |

The test suite checks free fall, rebound, sliding and orbits against theory on every run. The falls through air and the 3 kg collision were measured once for this table.

## Architecture

**Stack:** React 19, TypeScript, Vite, React Router, Three.js (React Three Fiber, Drei), Rapier compiled to WebAssembly, GSAP, Framer Motion, Zustand and CSS Modules.

```mermaid
flowchart LR
  input["Pointer, touch, keyboard"] --> hand["Hand<br>limited spring"]
  controls["Lab controls"] --> forces["Force laws<br>src/physics"]
  hand --> step["Rapier<br>fixed step"]
  forces --> step
  step --> meshes["Three.js scene"]
  step --> ledger["Energy account"]
  step --> kepler["Kepler prediction"]
  ledger --> readouts["Readouts and charts"]
  kepler --> meshes
  kepler --> readouts
```

```text
src/
  physics/      Laws, energy account, orbits, experiment set-ups. No React.
  data/         Pages, worlds, materials, celestial objects, experiments
  shaders/      GLSL for planets, stars and the black hole
  scenes/       One 3D composition per page, joining physics to rendering
  components/
    three/      Canvas wrapper, physics world, hand, camera, planets
    labs/       Frame shared by the three laboratories, energy chart
    layout/     Header, navigation, settings, footer, page transition
    ui/         Buttons, sliders, typography, loading and error states
  pages/        One lazily loaded chunk per route
  hooks/  lib/  store/  styles/
scripts/        Build steps: the engine as .wasm, one HTML file per page
tests/          Physics, engine, component and laboratory tests
e2e/            Browser tests on the production build
docs/           Reports, and the pictures shown on this page
```

### Technical decisions

| Decision | Reason |
| --- | --- |
| Physics laws are kept apart from React and rendering | They can be tested alone, and the scenes stay thin |
| Two independent computations of every orbit | If the simulation drifts, the predicted line moves, and you can see it |
| Fixed step instead of a frame-based one | The same start gives the same result at 60 or 144 Hz |
| Physics never depends on picture quality | A slower device shows a plainer picture of the same experiment |
| Quality follows measured frame times | A device's name says little about its speed |
| The engine ships as a `.wasm` file | It compiles while it downloads. As text inside JavaScript it was 30% larger |
| One table, [`src/data/site.ts`](src/data/site.ts), describes the pages | The router, titles, link previews, sitemap and tests cannot disagree |
| One HTML file per page, written at build time | Search engines and link previews read each page's own description, without a server |
| The state of an experiment is in its address | It survives a refresh and can be shared |
| Canvases start when near and stop off screen | Saves battery and graphics memory |

### Accessibility

- Every laboratory works with mouse, touch and keyboard. Whatever can be dragged also has a button.
- Results are announced to screen readers, and described in words below each laboratory.
- Settings has switches for less motion and for single-key shortcuts. The system's own motion preference is respected.
- Without WebGL 2, the site shows still pictures and explains why.

Method, results and gaps are in [ACCESSIBILITY_REPORT.md](docs/ACCESSIBILITY_REPORT.md).

## Installation

You need [Node.js](https://nodejs.org) 22.22 or newer.

```bash
git clone https://github.com/mohameden19961/Award-Worthy-3D-.git
cd Award-Worthy-3D-
npm install
```

## Development

```bash
npm run dev
```

Then open the address it prints, normally <http://localhost:5173>.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run lint` | Checks the code with Oxlint |
| `npm test` | Runs the unit and component tests |
| `npm run test:e2e` | Runs the browser tests on the last build |

### First experiments

1. Open `/experiments/gravity?study=drop&world=moon` and watch three masses land together. Switch to Earth and drop them again.
2. Open `/experiments/collision?setup=cradle`. Lift one ball, then two, and count how many leave the other side.
3. Open `/experiments/orbits`. Raise the orbital speed slowly from 1 and find where the ellipse opens into an escape, near 1.41.

## Production build

```bash
npm run build
npm run preview
```

`build` checks the types and writes the site into `dist/`. `preview` serves it with the security headers of the real host.

The result is a folder of static files. A host has to serve `404.html` for unknown addresses. The security headers are listed in [`vercel.json`](vercel.json) and should be copied to any other host.

To run the site from a subfolder, or from a host that cannot be configured, build with relative paths and addresses after a `#`:

```bash
VITE_ROUTER=hash VITE_BASE=./ npm run build
```

If the site moves, change `SITE_URL` in [`src/data/site.ts`](src/data/site.ts). Link previews, canonical addresses and the sitemap follow.

## Testing

```bash
npm test
```

| File | What it covers |
| --- | --- |
| [`laws.test.ts`](tests/laws.test.ts) | The equations: inverse-square law, Newton's third law, terminal velocity, momentum, restitution, Kepler's laws |
| [`engine.test.ts`](tests/engine.test.ts) | The real engine against theory: free fall, rebound, sliding, Newton's cradle, a full orbit, the energy account, repeatability |
| [`extremes.test.ts`](tests/extremes.test.ts) | The real engine at the limits of every control |
| [`guard.test.ts`](tests/guard.test.ts), [`rapier.test.ts`](tests/rapier.test.ts) | Recovery of lost bodies, and of an engine that fails to start |
| [`quality.test.ts`](tests/quality.test.ts) | Quality levels, the frame-time governor, saved settings |
| [`content.test.ts`](tests/content.test.ts), [`pages.test.ts`](tests/pages.test.ts) | Links, images, celestial data, page descriptions, sitemap, security policy |
| [`components/`](tests/components) | Controls, settings, shortcuts, page changes, the contact form, and the three laboratories with their real state |

The browser tests need Chromium once, then a build:

```bash
npx playwright install chromium
```

```bash
npm run build && npm run test:e2e
```

They open every page on a desktop and a phone profile, scan it for accessibility, use the laboratories, break things on purpose, including files that go missing during a release, and compare pictures of the pages that never change. Any error in the browser's console fails a test. The same checks run on GitHub after every push.

## Performance configuration

The site picks a quality level from the device, then follows the frame times it measures: down when frames run late, up when there is room to spare. A level that proved too slow is not tried again.

| | Low | Medium | High | Ultra |
| --- | ---: | ---: | ---: | ---: |
| Pixel ratio, at most | 1.25 | 1.5 | 1.75 | 2 |
| Shadow map | 512 | 1024 | 2048 | 2048 |
| Bloom and vignette | no | yes | yes | yes |
| Antialiasing samples | – | 2 | 4 | 8 |
| Particles | 30% | 60% | 100% | 100% |
| Black hole ray steps | 48 | 80 | 110 | 140 |

- **Visitors** choose a level in Settings, which also shows the measured frame rate.
- **For a test or a bug report,** add `?quality=low`, `medium`, `high` or `ultra` to any address.
- **Developers** find the levels in [`src/lib/quality.ts`](src/lib/quality.ts) and the rules for changing them in [`src/lib/governor.ts`](src/lib/governor.ts).

Measurements are in [PERFORMANCE_REPORT.md](docs/PERFORMANCE_REPORT.md).

## Known limitations

- **Scale.** Sizes and distances in the Universe and the orbit lab are chosen to be visible. The orbit lab's planets are invented.
- **Fixed star.** The star does not move, and planets ignore each other until you turn on mutual attraction.
- **Deep space.** Attraction is made far stronger than in nature so that it shows between small spheres. Beyond 13 m from the centre, a gentle pull keeps them in view.
- **Light spheres.** Spheres in the gravity lab have a density of 5.1 kg/m³, close to packing foam, so that air resistance shows over a few metres.
- **Lattice.** The sinking grid illustrates the strength of gravity. It is not a solution of general relativity.
- **Newtonian figures.** Values for the white dwarf and the neutron star leave out relativistic corrections. The mass and radius of the Vela Pulsar are typical values, not measurements.
- **Black hole.** The disk is far brighter and sharper than the real one. It starts at 2.6 $`r_s`$, slightly inside the last stable orbit at 3 $`r_s`$.
- **Bounciness.** At $`e = 1`$, a single bounce can be off by up to about 2%, so a perfect ball does not bounce forever at the same height.
- **Repeatability.** The same start gives the same result on the same device. Pointer input is never exactly the same twice.
- **Contact form.** Sending is simulated. No message leaves the browser.
- **Not tested on physical devices.** Safari, phones, tablets and real graphics chips are untested. See [BROWSER_COMPATIBILITY.md](docs/BROWSER_COMPATIBILITY.md).

## Project reports

| Document | Content |
| --- | --- |
| [PHASE_2_AUDIT.md](docs/PHASE_2_AUDIT.md) | The technical audit that Phase 2 started from |
| [PHASE_2_CHANGELOG.md](docs/PHASE_2_CHANGELOG.md) | What changed since, and why |
| [PERFORMANCE_REPORT.md](docs/PERFORMANCE_REPORT.md) | Measurements before and after |
| [BROWSER_COMPATIBILITY.md](docs/BROWSER_COMPATIBILITY.md) | What was tested where, and what was not |
| [ACCESSIBILITY_REPORT.md](docs/ACCESSIBILITY_REPORT.md) | Method, results and gaps |

## Credits

- **Coastlines:** [Natural Earth](https://www.naturalearthdata.com/), public domain. Terrain and clouds are generated.
- **Typefaces:** Anybody, Hanken Grotesk and STIX Two Text, under the SIL Open Font License.
- **Images:** frames from the site's own scenes.
