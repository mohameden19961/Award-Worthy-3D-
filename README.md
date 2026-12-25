# GRAVITY LAB

**Explore the laws of another dimension.** An interactive physics laboratory that runs entirely in the browser: throw spheres on five worlds, break a rack of steel balls, launch planets, and visit nine objects in order of their gravity.

**Live site:** https://gravity-lab-swart.vercel.app

A project by [mohameden19961](https://github.com/mohameden19961).

Everything you see move is computed live. There are no videos, no backend and no tracking.

![The homepage](public/og.jpg)

## Run it

You need Node.js 22.22 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints, normally http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Type check, then a production build in `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm test` | Unit tests, including the real physics engine running without a screen |
| `npm run typecheck` | TypeScript only |

### Hosting

**Vercel:** import the repository at https://vercel.com/new and press Deploy. `vercel.json` already holds the build settings and the rule that makes deep links work.

**Anywhere else:** the build is static. The site uses real paths such as `/experiments/gravity`, so the host must serve `index.html` for unknown paths. If yours cannot do that, or you want to serve it from a subfolder, build with hash addresses and relative files:

```bash
VITE_ROUTER=hash VITE_BASE=./ npm run build
```

### Quality settings

The site picks a quality level from the device and lowers it if frames run late. To fix a level, add `?quality=low`, `?quality=medium` or `?quality=high` to any address and load the page.

## The pages

| Path | What is there |
| --- | --- |
| `/` | A liquid-metal sphere that bulges toward your pointer, a pile of materials to throw, previews of the labs, the science |
| `/experiments` | Index with three live previews and ten ready-made studies you can search and filter |
| `/experiments/gravity` | Drop, throw, add and nudge spheres on Earth, the Moon, Mars, Jupiter, or in deep space where they attract each other |
| `/experiments/collision` | Launch, place and stack bodies. Set restitution, friction, size and mass, and watch where the energy goes |
| `/experiments/orbits` | Five planets and your own probes. Change speed and the star's pull, compare equal areas, ride along |
| `/universe` | A planetarium of nine objects, with the figures behind each |
| `/about` | Philosophy, a prediction to get wrong, and a list of what is simplified |
| `/contact` | A validated form that says plainly it does not send anything |

Every lab works with mouse, touch and keyboard. Shortcuts are listed at the bottom of each lab page.

## How it is built

React 19, TypeScript, Vite, React Router, Three.js through React Three Fiber and Drei, Rapier for rigid bodies, GSAP, Framer Motion, Zustand, CSS Modules with custom properties, and Lucide icons.

```
src/
  physics/      Laws and engine set-up. No React, no Three.js. This is what the tests cover.
  data/         Experiments, studies, worlds, celestial objects, navigation
  shaders/      GLSL: planets, stars, black hole, noise
  scenes/       One 3D composition per page. Joins physics to rendering
  components/
    three/      Reusable 3D parts: canvas wrapper, physics world, the hand, camera, planets
    labs/       The frame shared by the three laboratories, and the energy chart
    layout/     Header, navigation, footer, page transition
    ui/         Buttons, sliders, type, loading and error states
    home/ about/ experiments/ diagrams/
  hooks/  lib/  store/  styles/
  pages/        One lazily loaded chunk per route
tests/
```

### Main decisions

**A fixed physics step.** The engine advances in steps of 1/240 s (1/120 s in the gravity lab below the highest quality level), whatever the screen's refresh rate. The same start gives the same result, and a slow device runs in slow motion instead of breaking. Steps are taken one at a time, because the engine only reports contacts after each call and a fast bounce could otherwise go unseen.

**Your hand is a force.** Dragging never teleports an object. The pointer is one end of a damped spring with limited strength, so heavy things lag behind, light ones snap to you, and a throw keeps the speed you gave it. See `components/three/Hand.tsx`.

**An energy account that adds up.** The collision lab shows motion, height and heat. The engine's integrator makes a small bookkeeping error when it updates speed before position. `physics/energy.ts` corrects for it, so heat on the chart comes from collisions and not from rounding.

**Orbits are simulated, then checked.** Planets are bodies pulled by an inverse-square force. The dotted path is worked out separately with Kepler's equations. When the two agree, both are right.

**Lensing by ray tracing.** The black hole's shader bends each ray step by step around the mass, which is why the far side of the disk appears above and below the shadow.

**Type with mass.** Headlines use a variable font with adjustable width and weight. Each letter carries a mass, the pointer adds to letters near it, and the rest of the line gives up the same width. See `components/ui/MassType.tsx`.

**One rule for shape.** Round things can be moved, square things hold still.

**A budget per device.** `lib/quality.ts` sets resolution, particle counts, shader steps, shadows and body limits for three levels. Canvases start as they come near, stop off screen, and release their graphics context when far away. The physics engine is the largest download, so only pages that open with physics wait for it.

### Accessibility and fallbacks

- Keyboard control in every lab, a skip link, visible focus, labelled controls, and status messages for screen readers.
- With reduced motion set in the operating system, decorative movement stops. Simulations still run, because you start them yourself and can pause them.
- Without WebGL 2 the site shows still pictures, explains why, and replaces lab controls with a note. Text, search, the ship experiment and the form still work.

## Limits worth knowing

- **Contact form.** Sending is simulated in `src/lib/contact.ts`. Replace the body of `simulateSend` with a request to connect a real service. The switch beside the button lets you see the failure state.
- **Social links** in the footer open each network's front page, since the brand is fictional. Change them in `src/data/navigation.ts`.
- **Scale.** Sizes and distances in the Universe and the orbit lab are chosen to be visible. The numbers beside them are real.
- **Planets ignore each other** in the orbit lab until you turn on mutual gravity.
- **Bounciness** follows the slider to within about 1%, measured as the speed kept per bounce. At exactly 1 a single bounce can still lose up to about 2%, so a "perfect" ball slowly settles.
- **Repeatability** holds for the same steps on the same device. Your own pointer input is never exactly the same twice.

## Credits

- Coastlines: [Natural Earth](https://www.naturalearthdata.com/), public domain. `public/textures/earth.webp` packs land, dryness and ice into its red, green and blue channels. Hills and clouds are generated.
- Typefaces: Anybody, Hanken Grotesk and STIX Two Text, all under the SIL Open Font License.
- Pictures in `public/renders/` are frames from the site's own scenes.
