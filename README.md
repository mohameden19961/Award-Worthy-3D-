# GRAVITY LAB

**An interactive physics laboratory that runs in the browser.** Drop spheres on five worlds, collide steel balls, launch planets into orbit, and compare nine celestial objects by the strength of their gravity.

[Open the live site](https://gravity-lab-swart.vercel.app) · A project by [mohameden19961](https://github.com/mohameden19961)

![The Gravity Lab homepage](public/og.jpg)

## Contents

- [Overview](#overview)
- [The physics](#the-physics)
- [Numerical method](#numerical-method)
- [Validation](#validation)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Assumptions and limits](#assumptions-and-limits)
- [Credits](#credits)

## Overview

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

**Mutual attraction.** In deep space, every pair of spheres attracts. A softening length $`\varepsilon = 0.6`$ m keeps the force finite when two bodies touch:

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

This is why the far side of the disk appears above and below the shadow. The disk also shows the Doppler effect and gravitational redshift. Rays take 48, 80 or 110 steps, depending on the quality level.

## Numerical method

**Fixed time step.** Rapier advances in steps of 1/240 s with six solver iterations, whatever the screen's refresh rate. The gravity lab uses 1/120 s on low and medium quality. A long frame is clamped, so a slow device runs in slow motion instead of becoming unstable. Steps are taken one at a time, because the engine reports contacts only after each call and a fast bounce could otherwise be missed.

**External forces.** Drag, mutual attraction and the star's pull are applied as impulses $`\mathbf F\,\Delta t`$ before every step.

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
  data/         Worlds, materials, celestial objects, experiments
  shaders/      GLSL for planets, stars and the black hole
  scenes/       One 3D composition per page, joining physics to rendering
  components/
    three/      Canvas wrapper, physics world, hand, camera, planets
    labs/       Frame shared by the three laboratories, energy chart
    layout/     Header, navigation, footer, page transition
    ui/         Buttons, sliders, typography, loading and error states
  pages/        One lazily loaded chunk per route
  hooks/  lib/  store/  styles/
tests/          Physics, engine and content tests
```

### Technical decisions

| Decision | Reason |
| --- | --- |
| Physics laws are kept apart from React and rendering | They can be tested alone, and the scenes stay thin |
| Two independent computations of every orbit | If the simulation drifts, the predicted line moves, and you can see it |
| Fixed step instead of a frame-based one | The same start gives the same result at 60 or 144 Hz |
| Three quality levels, chosen from the device | Resolution, shadows, particles and ray steps change; no feature is removed |
| Only pages that open with physics wait for the engine | It is the largest download |
| Canvases start when near and stop off screen | Saves battery and graphics memory |

The quality level drops by itself if frames run late. To lock a level, add `?quality=low`, `?quality=medium` or `?quality=high` to any address.

### Accessibility

- Every laboratory works with mouse, touch and keyboard. Shortcuts are listed at the bottom of each page.
- Controls are labelled, focus is visible, and status messages reach screen readers.
- With reduced motion set in the operating system, decorative movement stops. Simulations still run, and can be paused.
- Without WebGL 2, the site shows still pictures and explains why.

## Getting started

You need [Node.js](https://nodejs.org) 22.22 or newer.

```bash
git clone https://github.com/mohameden19961/Award-Worthy-3D-.git
cd Award-Worthy-3D-
npm install
npm run dev
```

Then open the address it prints, normally <http://localhost:5173>.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm test` | Runs the test suite |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Checks the types, then builds into `dist/` |
| `npm run preview` | Serves that build on your machine |

### First experiments

1. Open `/experiments/gravity?study=drop&world=moon` and watch three masses land together. Switch to Earth and drop them again.
2. Open `/experiments/collision?setup=cradle`. Lift one ball, then two, and count how many leave the other side.
3. Open `/experiments/orbits`. Raise the orbital speed slowly from 1 and find where the ellipse opens into an escape, near 1.41.

## Testing

```bash
npm test
```

| File | What it covers |
| --- | --- |
| [`tests/laws.test.ts`](tests/laws.test.ts) | The equations: inverse-square law, Newton's third law, terminal velocity, momentum, restitution, Kepler's laws |
| [`tests/engine.test.ts`](tests/engine.test.ts) | The real engine against theory: free fall, rebound, sliding, Newton's cradle, a full orbit, the energy account, repeatability |
| [`tests/content.test.ts`](tests/content.test.ts) | Links, images, the celestial data and form validation |

## Assumptions and limits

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

## Credits

- **Coastlines:** [Natural Earth](https://www.naturalearthdata.com/), public domain. Terrain and clouds are generated.
- **Typefaces:** Anybody, Hanken Grotesk and STIX Two Text, under the SIL Open Font License.
- **Images:** frames from the site's own scenes.
