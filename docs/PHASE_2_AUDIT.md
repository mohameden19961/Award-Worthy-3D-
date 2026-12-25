# Phase 2 technical audit

Audited revision: `48e65b7` (Phase 1, in production). Audit date: 25 December 2026.
No application file was changed before this document was finished.

- [How the audit was done](#how-the-audit-was-done)
- [Summary](#summary)
- [Rendering and performance](#rendering-and-performance)
- [Physics](#physics)
- [Architecture and reliability](#architecture-and-reliability)
- [Interface and design system](#interface-and-design-system)
- [Accessibility](#accessibility)
- [Browsers and devices](#browsers-and-devices)
- [Security](#security)
- [SEO and web quality](#seo-and-web-quality)
- [Testing](#testing)
- [What is sound and should stay](#what-is-sound-and-should-stay)
- [Baseline measurements](#baseline-measurements)

## How the audit was done

1. **Reading.** Every source file, stylesheet, test and configuration file (about 16,000 lines).
2. **Measuring.** The untouched production build, served locally with Brotli and the headers of `vercel.json`. A probe wrapped the WebGL2 API and `requestAnimationFrame` to count draw calls, triangles, uploads and live GPU objects.
3. **Checking suspicions.** Each suspected bug was reproduced, either in a real page or on the project's own Rapier build. Findings marked **reproduced** have a recorded result. Findings marked **by reading** follow from the code alone.

**Environment.** Linux container, 4 virtual Intel Xeon cores, 15 GB of memory, no GPU. WebGL runs in software (SwiftShader in Chromium, llvmpipe in Firefox). Counts such as draw calls, triangles and bytes are exact and carry over to any device. Frame rates measured here **do not** represent a real GPU, and this document never presents them as if they did.

**Severity**

| Level | Meaning |
| --- | --- |
| High | Wrong result, broken interaction, WCAG level A failure, or a large cost paid by every visitor |
| Medium | Visible weakness for some visitors or settings, or a risk that grows with the project |
| Low | Tidiness, or a small gain |

No finding was critical: the site works, builds cleanly and has no known vulnerable dependency.

## Summary

| ID | Finding | Severity | Evidence |
| --- | --- | --- | --- |
| [R1](#r1-an-off-screen-scene-renders-at-the-top-of-the-home-page) | An off-screen scene renders at the top of the home page | High | Reproduced |
| [R2](#r2-strobe-trails-draw-116-million-triangles-a-frame) | Strobe trails draw 1.16 million triangles a frame | High | Reproduced |
| [R3](#r3-quality-only-ever-goes-down-and-cannot-be-chosen) | Quality only ever goes down and cannot be chosen | High | By reading |
| [R4](#r4-motion-is-not-interpolated-between-physics-steps) | Motion is not interpolated between physics steps | High | By reading |
| [R5](#r5-the-physics-engine-is-shipped-as-text) | The physics engine is shipped as text | Medium | Reproduced |
| [R6](#r6-the-shadow-budget-is-ignored) | The shadow budget is ignored | Medium | By reading |
| [R7](#r7-buffers-are-uploaded-when-nothing-changed) | Buffers are uploaded when nothing changed | Medium | Reproduced |
| [R8](#r8-identical-geometry-is-built-once-per-object) | Identical geometry is built once per object | Medium | Reproduced |
| [R9](#r9-objects-are-allocated-inside-the-physics-loop) | Objects are allocated inside the physics loop | Medium | By reading |
| [R10](#r10-late-fonts-move-the-layout) | Late fonts move the layout | Medium | Reproduced |
| [P1](#p1-planets-break-newtons-third-law-at-close-range) | Planets break Newton's third law at close range | High | Reproduced |
| [P2](#p2-a-sphere-can-leave-the-gravity-lab-for-good) | A sphere can leave the gravity lab for good | High | Reproduced |
| [P3](#p3-zero-star-gravity-produces-infinity) | Zero star gravity produces "Infinity" | High | Reproduced |
| [P4](#p4-orbit-velocity-is-read-half-a-step-late) | Orbit velocity is read half a step late | Medium | Reproduced |
| [P5](#p5-nothing-guards-against-invalid-numbers-or-runaway-speed) | Nothing guards against invalid numbers or runaway speed | Medium | By reading |
| [A1](#a1-a-second-click-during-a-page-change-is-lost) | A second click during a page change is lost | High | Reproduced |
| [A2](#a2-errors-leave-no-trace-and-a-new-deployment-strands-open-tabs) | Errors leave no trace, and a new deployment strands open tabs | Medium | Reproduced |
| [A3](#a3-the-state-of-an-experiment-is-not-in-its-address) | The state of an experiment is not in its address | Medium | By reading |
| [A4](#a4-duplicated-helpers-and-a-circular-import) | Duplicated helpers and a circular import | Low | By reading |
| [A5](#a5-no-linter-although-the-code-relies-on-one) | No linter, although the code relies on one | Medium | By reading |
| [U1](#u1-the-token-set-is-incomplete) | The token set is incomplete | Medium | Measured |
| [U2](#u2-some-states-are-not-communicated) | Some states are not communicated | Medium | By reading |
| [X1](#x1-single-key-shortcuts-cannot-be-turned-off) | Single-key shortcuts cannot be turned off | High | Reproduced |
| [X2](#x2-focus-reaches-links-behind-the-loading-screen) | Focus reaches links behind the loading screen | Medium | Reproduced |
| [X3](#x3-slider-marks-are-too-small-to-hit) | Slider marks are too small to hit | Medium | Reproduced |
| [X4](#x4-laboratory-events-are-silent) | Laboratory events are silent | Medium | By reading |
| [X5](#x5-the-mobile-menu-does-not-hide-the-page-from-screen-readers) | The mobile menu does not hide the page from screen readers | Medium | By reading |
| [X6](#x6-some-information-needs-a-pointer) | Some information needs a pointer | Medium | By reading |
| [B1](#b1-only-chromium-had-ever-been-tested) | Only Chromium had ever been tested | Medium | Now measured |
| [S1](#s1-no-security-headers) | No security headers | Medium | Reproduced |
| [S2](#s2-placeholder-social-links) | Placeholder social links | Low | By reading |
| [E1](#e1-every-page-shares-one-description-and-one-preview) | Every page shares one description and one preview | Medium | Reproduced |
| [E2](#e2-robotstxt-sitemapxml-and-unknown-pages-answer-200-with-the-app) | `robots.txt`, `sitemap.xml` and unknown pages answer 200 with the app | Medium | Reproduced |
| [E3](#e3-one-icon-no-manifest) | One icon, no manifest | Low | By reading |
| [T1](#t1-nothing-tests-the-interface) | Nothing tests the interface | High | By reading |
| [T2](#t2-tests-do-not-run-on-their-own) | Tests do not run on their own | Medium | By reading |

## Rendering and performance

### R1. An off-screen scene renders at the top of the home page

- **Severity:** High
- **Files:** `src/hooks/useInView.ts`, `src/components/three/CanvasScene.tsx`
- **Problem.** The hero fills the first screen exactly. The next section, "Pick something up", begins at the pixel where the screen ends. It is invisible, yet it renders on every frame.
- **Explanation.** `IntersectionObserver` reports `isIntersecting: true` for two boxes that only share an edge. `CanvasScene` trusts that flag to start its frame loop. Measured over three seconds at scroll 0, 1280 × 800: 168 draw calls for the hero, 266 for the hidden section. The hidden scene also runs nine rigid bodies at 120 Hz and a transmission pass.
- **Solution.** Require a real overlap (`intersectionRect` with an area) before calling a scene visible.
- **Expected impact.** About 60% fewer draw calls on the landing view, for every visitor, with no visual change.

### R2. Strobe trails draw 1.16 million triangles a frame

- **Severity:** High
- **Files:** `src/scenes/CollisionLabScene.tsx` (`Strobe`)
- **Problem.** The collision lab draws 1,158,000 triangles a frame for about fifteen visible objects.
- **Explanation.** Trails are three instanced meshes with 220 slots each, one per shape. All 660 slots are always drawn, including empty ones and exposures that have faded to black. Spheres use the full 56 × 40 geometry. Every slot's colour is also rewritten and uploaded on every frame, which accounts for most of the 51 KB sent to the GPU per frame.
- **Solution.** Draw only live exposures (`count`), fade in the shader from a birth time instead of rewriting colours, and use a lighter sphere for a shape that is only a glowing outline.
- **Expected impact.** Several times fewer triangles after a launch, close to none at rest. This is the scene most likely to fail on a phone.

### R3. Quality only ever goes down and cannot be chosen

- **Severity:** High
- **Files:** `src/lib/quality.ts`, `src/store/app.ts`, `src/components/three/CanvasScene.tsx` (`FrameGovernor`)
- **Problem.** A slow moment, such as another tab busy for four seconds, lowers quality for the rest of the visit. A visitor cannot see or change the setting except through an undocumented URL parameter. There is no tier above High for strong GPUs.
- **Explanation.** `FrameGovernor` steps down after two slow samples and has no path up. It judges by the mean alone, so a steady 50 fps on a slow display and a stuttering 50 fps look the same. The tier comes from core count, memory and a renderer name, and is never confirmed by a measurement.
- **Solution.** Four tiers (Ultra, High, Medium, Low). A governor that is a pure, tested function: it steps down on sustained slow frames, steps up only after a long comfortable period, and remembers a tier that failed so it does not oscillate. A quality control in the interface, stored on the device, with an automatic mode.
- **Expected impact.** Stable frame rates on weak devices, better pictures on strong ones, and a visitor who stays in charge.

### R4. Motion is not interpolated between physics steps

- **Severity:** High
- **Files:** `src/components/three/PhysicsWorld.tsx`
- **Problem.** Objects are drawn at the last whole physics step.
- **Explanation.** At 240 steps a second on a 60 Hz display this is exact. Elsewhere it is not. Slow motion in the collision lab runs at 0.12 × 240 = 28.8 steps a second, so on a 60 Hz display about half the frames show no movement: slow motion, the mode meant for looking closely, is the least smooth. On a 144 Hz display at normal speed, frames advance by two steps, then one, then two.
- **Solution.** Keep the fixed step and draw each body between its last two states, in proportion to the time left over.
- **Expected impact.** Movement on every frame, at any speed and refresh rate. The simulation itself stays identical.

### R5. The physics engine is shipped as text

- **Severity:** Medium
- **Files:** `vite.config.ts`, `node_modules/@dimforge/rapier3d-compat`
- **Problem.** Rapier's WebAssembly binary travels inside JavaScript as a 2.09 million character base64 string.
- **Explanation.** The whole chunk is 2,236 KB, or 615 KB with Brotli. The same binary as a file is 1,569 KB, or 429 KB with Brotli. Base64 also has to be parsed as JavaScript and decoded on the main thread, and it prevents streaming compilation. The package already contains the binary as a separate file.
- **Solution.** At build time, replace the embedded string with a reference to that file. Same engine, same version, no new dependency.
- **Expected impact.** Roughly 30% less to download for the largest asset, and less main-thread work before a lab starts.

### R6. The shadow budget is ignored

- **Severity:** Medium
- **Files:** `src/scenes/GravityLabScene.tsx`, `src/scenes/CollisionLabScene.tsx`, `src/scenes/HeroScene.tsx`, `src/scenes/ShowcaseScene.tsx`, `src/scenes/FeaturedScenes.tsx`
- **Problem.** The quality budget defines a shadow map of 512, 1024 or 2048 pixels. No scene reads it.
- **Explanation.** Both labs hard-code 2048 × 2048, so a phone on the Low tier fills sixteen times more shadow texels than its budget allows.
- **Solution.** Read the size from the budget everywhere.
- **Expected impact.** Less GPU memory and fill on exactly the devices that need it.

### R7. Buffers are uploaded when nothing changed

- **Severity:** Medium
- **Files:** `src/scenes/OrbitsLabScene.tsx`, `src/scenes/CollisionLabScene.tsx`
- **Problem.** The orbit lab sends 28 KB to the GPU per frame at rest and 73 KB with eight probes. Impact rings are uploaded on every frame, even with none visible.
- **Explanation.** `needsUpdate` is set on every frame, but a trail gains a point only every 0.03 simulated seconds, and nothing moves while paused.
- **Solution.** Mark buffers dirty only when they were written.
- **Expected impact.** Uploads fall with activity, and to zero when paused.

### R8. Identical geometry is built once per object

- **Severity:** Medium
- **Files:** `src/scenes/GravityLabScene.tsx`, `src/scenes/CollisionLabScene.tsx`, `src/scenes/ShowcaseScene.tsx`, `src/components/three/Planet.tsx`
- **Problem.** Each sphere in the gravity lab owns a private copy of the same unit sphere.
- **Explanation.** Filling the lab from 8 to 28 spheres raises live GPU buffers from 77 to 157. Every copy is 56 × 40 segments regardless of tier, and is drawn twice (colour and shadow), which gives 244,000 triangles for 28 spheres.
- **Solution.** One shared geometry per shape and tier.
- **Expected impact.** Constant geometry memory whatever the number of objects, faster insertion, and fewer triangles on lower tiers.

### R9. Objects are allocated inside the physics loop

- **Severity:** Medium
- **Files:** `src/scenes/GravityLabScene.tsx`, `src/scenes/OrbitsLabScene.tsx`, `src/scenes/CollisionLabScene.tsx`, `src/physics/forces.ts`, `src/components/three/Cradle.tsx`
- **Problem.** Force code runs up to 240 times a second and builds arrays and vectors on each pass.
- **Explanation.** Examples: `[...registry.values()]` and one force object per body per step, a cloned vector per arrow per frame, and an energy meter that walks every body three times per step.
- **Solution.** Write results into reused storage, and merge the passes.
- **Expected impact.** Less garbage collection, which is a source of irregular frames on phones.

### R10. Late fonts move the layout

- **Severity:** Medium
- **Files:** `index.html`, `src/styles/global.css`, `src/components/ui/LoadingScreen.tsx`
- **Problem.** Cumulative Layout Shift is 0.129 on the desktop home page. Google's "good" limit is 0.1.
- **Explanation.** The display and interface fonts are discovered only after the stylesheet is parsed. Letters on the loading screen are laid out in a fallback font and move when the real one arrives.
- **Solution.** Preload the two fonts needed for the first paint.
- **Expected impact.** CLS under 0.1 and a steadier first second.

## Physics

### P1. Planets break Newton's third law at close range

- **Severity:** High
- **Files:** `src/scenes/OrbitsLabScene.tsx` (`Gravity`)
- **Problem.** With "Planets pull on each other" switched on, the two forces in a pair are not equal and opposite.
- **Explanation.** Each force is softened by the *other* body's radius only, so the two directions use different distances. Between Goliath and Vesper sized bodies the ratio of the two forces is 1.08 at a distance of 3, 1.76 at 1, and 6.2 at 0.4. It should always be 1. The law is stated in the site's own copy. The code also repeats formulas that already exist, and are tested, in `src/physics/forces.ts`.
- **Solution.** One symmetric softening length per pair, in a pure tested function.
- **Expected impact.** Momentum between planets is conserved.

### P2. A sphere can leave the gravity lab for good

- **Severity:** High
- **Files:** `src/scenes/GravityLabScene.tsx`
- **Problem.** The arena has walls but no ceiling. With the gravity slider at 0, a thrown sphere climbs past the 59 m walls and never comes back.
- **Explanation.** Simulated for one minute at the hand's own speed limit: the sphere is 875 m up and 260 m to the side. It still counts towards the sphere limit, still costs physics time, and still appears in "Fastest sphere". Nothing tells the visitor where it went.
- **Solution.** A limit volume around the arena. A sphere that leaves it is returned above the platform, and the lab says so.
- **Expected impact.** No lost objects at any setting.

### P3. Zero star gravity produces "Infinity"

- **Severity:** High
- **Files:** `src/physics/kepler.ts`, `src/scenes/OrbitsLabScene.tsx`, `src/pages/Orbits.tsx`
- **Problem.** Moving "Star's gravity" to 0, which the slider allows, shows "6354.65 × circular" and "Eccentricity Infinity".
- **Explanation.** `orbitFromState` divides by the gravitational parameter. The predicted path is then filled with invalid coordinates and disappears.
- **Solution.** Treat zero gravity as its own case: motion in a straight line, no circular speed, no eccentricity.
- **Expected impact.** Correct readings, and a chance to show Newton's first law instead of an error.

### P4. Orbit velocity is read half a step late

- **Severity:** Medium
- **Files:** `src/scenes/OrbitsLabScene.tsx`, `src/physics/orbitSystem.ts`
- **Problem.** The energy of an orbit, and so its displayed eccentricity and period, wobbles near the star.
- **Explanation.** The integrator applies a kick and then moves the body, so stored velocity belongs to a moment half a step away from stored position. Worst energy error over ten laps: 0.65% at e = 0.51, 5.5% at e = 0.75. The orbit itself is stable (after ten laps at e = 0.75 it misses its start by 1% of its semi-major axis), so this is mainly an error of reading and of starting.
- **Solution.** Offset the starting velocity by half a kick and undo the offset when reading. That turns the scheme into the standard leapfrog method, second-order accurate, for two extra vector operations.
- **Expected impact.** An energy error many times smaller, with the same number of steps.

### P5. Nothing guards against invalid numbers or runaway speed

- **Severity:** Medium
- **Files:** `src/components/three/PhysicsWorld.tsx`, `src/scenes/GravityLabScene.tsx`, `src/components/three/Hand.tsx`
- **Problem.** One non-finite value given to Rapier makes the whole world unusable, and no code checks for it. The keyboard "push" adds 2.4 m/s per press without limit, although throwing by hand is limited to 22 m/s.
- **Explanation.** Continuous collision detection is on for every moving body, so ordinary tunnelling is covered. Combinations at the end of every slider, and rapid repeated input, have never been tested.
- **Solution.** A small guard, tested alone, that rejects non-finite input, limits speed, and restores a body whose state is invalid. Regression tests at the extremes.
- **Expected impact.** A simulation that cannot be broken from the interface.

## Architecture and reliability

### A1. A second click during a page change is lost

- **Severity:** High
- **Files:** `src/components/layout/PageTransition.tsx`
- **Problem.** Click "Experiments", then "Universe" 0.12 seconds later. You arrive on Experiments, and the second click has no effect.
- **Explanation.** `go` returns early while a transition runs. The same flag is reset only at the end of the animation, so an exception on the way would block navigation until a reload.
- **Solution.** Remember the latest destination and go there, and always clear the flag.
- **Expected impact.** The site goes where the last click pointed.

### A2. Errors leave no trace, and a new deployment strands open tabs

- **Severity:** Medium
- **Files:** `src/components/ui/ErrorBoundary.tsx`, `src/App.tsx`, `src/main.tsx`
- **Problem.** Each deployment renames the page files. A tab opened before it cannot load a page it has not visited yet. The visitor then sees "This page didn't load" and has to reload by hand. Caught errors are not logged.
- **Explanation.** Vite announces this case with a `vite:preloadError` event, which nothing listens to.
- **Solution.** Reload once automatically when a page file is missing, guarded so that it cannot loop. Log errors to the console with their component stack.
- **Expected impact.** Deployments become invisible to visitors, and problems can be diagnosed.

### A3. The state of an experiment is not in its address

- **Severity:** Medium
- **Files:** `src/pages/Gravity.tsx`, `src/pages/Collision.tsx`, `src/pages/Universe.tsx`
- **Problem.** The labs read `?world=mars&study=drop` when they open, but choosing Mars inside the lab does not change the address. Refreshing loses the choice, and it cannot be shared.
- **Explanation.** Parameters initialise local state once.
- **Solution.** Mirror the main choices into the address with `replace`, so the Back button still leaves the page.
- **Expected impact.** Refresh, bookmark and share all work.

### A4. Duplicated helpers and a circular import

- **Severity:** Low
- **Files:** `src/components/layout/Header.tsx`, `src/components/layout/Navigation.tsx`, `src/scenes/*`
- **Problem.** `Header` imports `Navigation`, which imports `isActive` back from `Header`. Line creation and disposal, zoom handlers and body registries are written separately in several scenes. One zoom handler uses `dolly`, the others `dollyTo`.
- **Solution.** Move `isActive` next to the routes, and share the repeated scene helpers.
- **Expected impact.** One place to fix each behaviour.

### A5. No linter, although the code relies on one

- **Severity:** Medium
- **Files:** `package.json`
- **Problem.** The source contains `eslint-disable` comments, but no linter is installed. Mistakes in hook dependencies are caught only by eye.
- **Solution.** Add a linter with the React hooks and accessibility rules, as a development dependency, and fix what it finds.
- **Expected impact.** A class of bugs is caught before review.

## Interface and design system

### U1. The token set is incomplete

- **Severity:** Medium
- **Files:** `src/styles/tokens.css` and 38 CSS modules
- **Problem.** Colour, display type and spacing are tokens. Radii, small text sizes, shadows and durations are not.
- **Explanation.** Counted in the stylesheets: 17 uses of `1.125rem`, 13 of `0.9375rem`, 5 of `1.0625rem` and 2 of `15px` beside the type tokens; four panel radii between 20 and 26 px; ten different transition durations; sixteen literal hover or surface colours, `#0c0b18` alone six times; and eight breakpoints.
- **Solution.** Complete the token set, replace the literals that mean the same thing, and leave the deliberate one-off display sizes alone.
- **Expected impact.** Consistency, without any change to the visual identity.

### U2. Some states are not communicated

- **Severity:** Medium
- **Files:** `src/components/labs/LabLayout.tsx`, `src/pages/*`, `src/components/three/CanvasScene.tsx`
- **Problem.** An empty lab looks like a broken one. Nothing shows on the scene itself that it is paused or in slow motion. Removing a sphere cannot be undone. While a scene loads, a pulsing area is the only sign.
- **Solution.** A short message for an empty lab with the action that fills it, a visible paused state, undo for removal, and a loading label that appears when loading takes long enough to be noticed.
- **Expected impact.** The visitor always knows what is happening and how to recover.

## Accessibility

Automated result before any change: axe-core 4 (WCAG 2.0 to 2.2, A and AA, and best practices) found one failing rule, on two pages. Lighthouse gave 96 to 100. The findings below show why a clean automated result is not enough.

### X1. Single-key shortcuts cannot be turned off

- **Severity:** High
- **Files:** `src/hooks/useHotkeys.ts`, all lab pages
- **Problem.** Pressing <kbd>A</kbd> anywhere on the page adds a sphere. Someone who dictates text or presses keys by accident triggers actions they did not intend.
- **Explanation.** WCAG 2.1.4 (level A) asks for single-character shortcuts to be switchable, remappable, or active only on focus. None applies.
- **Solution.** A switch in the shortcut list, remembered on the device.
- **Expected impact.** A level A failure is removed.

### X2. Focus reaches links behind the loading screen

- **Severity:** Medium
- **Files:** `src/components/ui/LoadingScreen.tsx`, `src/App.tsx`
- **Problem.** While the loading screen covers the page, Tab moves through the hidden header.
- **Solution.** Make the page `inert` until the loading screen leaves.
- **Expected impact.** Focus is always visible.

### X3. Slider marks are too small to hit

- **Severity:** Medium
- **Files:** `src/components/ui/Slider.module.css`
- **Problem.** The "Moon", "Earth", "Jupiter", "Circle" and "Escape" buttons are 18.4 px high. WCAG 2.5.8 (AA) asks for 24.
- **Solution.** Enlarge the touch area without enlarging the text.

### X4. Laboratory events are silent

- **Severity:** Medium
- **Files:** `src/pages/Gravity.tsx`, `src/pages/Collision.tsx`, `src/pages/Orbits.tsx`
- **Problem.** The canvas is one labelled image. Someone who cannot see it is not told that a sphere was added, that three spheres have landed, or that a planet fell into the star, although all of it can be triggered from the keyboard.
- **Solution.** One polite live region per lab, fed with events and kept quiet otherwise.
- **Expected impact.** An experiment can be run and its result known without the picture.

### X5. The mobile menu does not hide the page from screen readers

- **Severity:** Medium
- **Files:** `src/components/layout/Navigation.tsx`
- **Problem.** The menu traps keyboard focus correctly, but it is not a dialog, and the page behind it stays reachable with a screen reader's own navigation.
- **Solution.** Mark it as a modal dialog and make the page behind it inert.

### X6. Some information needs a pointer

- **Severity:** Medium
- **Files:** `src/components/labs/EnergyChart.tsx`, `src/components/experiments/Previews.tsx`
- **Problem.** The value of the energy chart at an earlier moment appears only on hover. Restitution and eccentricity in the three previews of the Experiments page follow the pointer only.
- **Solution.** Arrow keys on the chart, and a keyboard equivalent for the previews.

**Contrast.** axe-core cannot judge text over a canvas or picture and left up to 83 text nodes per page undecided. These are measured from pixels in the accessibility stage.

## Browsers and devices

### B1. Only Chromium had ever been tested

- **Severity:** Medium
- **Problem.** Phase 1 was tested in Chromium only, and said so.
- **Result of this audit.** The Phase 1 build was run in Firefox 162 and in WebKitGTK 2.52.6. WebKitGTK shares its engine with Safari but is **not** Safari. All nine routes load and render, and the keyboard, slider, drag, form and history checks pass in both.
- **Still untested.** Safari on macOS and iOS, and every physical phone and tablet. They cannot be reached from this environment and are reported as untested.
- **Solution.** Keep the cross-engine script, and publish a compatibility report that separates tested from untested.

## Security

`npm audit`: 0 known vulnerabilities in 170 packages. The lockfile records an integrity hash for each. The source contains no `dangerouslySetInnerHTML`, `innerHTML`, `eval` or `new Function`. The only external links use `rel="noreferrer"`. No key, token or private address is in the repository. The contact form sends nothing, and says so.

### S1. No security headers

- **Severity:** Medium
- **Files:** `vercel.json`, `index.html`
- **Problem.** The site can be framed by any other site, and no Content Security Policy limits what a compromised dependency could load or send.
- **Solution.** A strict policy (same origin only, plus `'wasm-unsafe-eval'`, which WebAssembly requires), with `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and `frame-ancestors`. Verified against every page in every engine before release.
- **Limit.** These headers protect visitors' browsers. The project has no server code, so there is no server-side security to claim.

### S2. Placeholder social links

- **Severity:** Low
- **Files:** `src/data/navigation.ts`
- **Problem.** The footer links to the front pages of four networks. Only one, GitHub, has a real destination for this project.
- **Solution.** Point GitHub to the repository and remove links that lead nowhere useful.

## SEO and web quality

### E1. Every page shares one description and one preview

- **Severity:** Medium
- **Files:** `index.html`, `src/App.tsx`
- **Problem.** Titles change in the browser, but the HTML of every address has the same title, description and Open Graph tags. Social networks and many crawlers read only the HTML. `og:image` is a relative path, which most of them ignore. There is no `og:url` and no canonical address.
- **Solution.** Write one HTML file per route at build time, from the same route table the application uses.
- **Expected impact.** Correct previews and search results for each page, with no server.

### E2. `robots.txt`, `sitemap.xml` and unknown pages answer 200 with the app

- **Severity:** Medium
- **Files:** `vercel.json`, `public/`
- **Problem.** The catch-all rewrite returns the application for any address. Lighthouse reads HTML where it expects `robots.txt` ("robots.txt is not valid", SEO 91). Mistyped addresses are indexed as real pages.
- **Solution.** Generate both files, rewrite only known routes, and serve a real `404.html` with status 404.

### E3. One icon, no manifest

- **Severity:** Low
- **Files:** `index.html`, `public/`
- **Problem.** Only an SVG icon exists. iOS ignores it for the home screen.
- **Solution.** Add a PNG touch icon and a small manifest.

## Testing

### T1. Nothing tests the interface

- **Severity:** High
- **Files:** `tests/`
- **Problem.** 44 tests cover the physics, the content and the links, and they are good. None renders a component, opens a page or clicks a button. Findings A1, P3 and X2 would each have been caught by one.
- **Solution.** Component tests in a simulated browser, and Playwright tests on the production build: every route, desktop and mobile navigation, lab controls, simulation life cycle, contact form, error screens, 404, accessibility scan, and picture comparison where pictures are deterministic.

### T2. Tests do not run on their own

- **Severity:** Medium
- **Problem.** Nothing prevents a failing change from reaching `main`, which deploys itself.
- **Solution.** A workflow that runs types, lint, unit tests, build and browser tests on each push.

## What is sound and should stay

- The physics is real, documented and tested against theory. Pure functions are kept apart from React.
- WebGL contexts are created in one place and released properly. After three rounds through all pages, no context stayed alive and the heap settled near 15 MB.
- Scenes read engine state directly and publish numbers a few times a second, so React does not re-render with the simulation.
- Routes are split into chunks. No page loads another page's scene.
- Reduced motion, focus order, native inputs, labelled canvases and a fallback without WebGL already exist.
- Every dependency is used. `gsap` and `framer-motion` overlap, but both were requested in the original brief.

## Baseline measurements

Recorded on `48e65b7` before any change. `PERFORMANCE_REPORT.md` compares them with the final build.

### Bundle

| File | Raw | Brotli |
| --- | ---: | ---: |
| `rapier` (engine, base64) | 2,236 KB | 615 KB |

| File | Raw | Gzip |
| --- | ---: | ---: |
| `rapier` | 2,236 KB | 842 KB |
| `extends` (Three.js, React Three Fiber) | 921 KB | 243 KB |
| `index` (React, router, motion libraries, shell) | 508 KB | 173 KB |
| `Effects` (post-processing) | 128 KB | 42 KB |
| `Studio` | 59 KB | 21 KB |
| All stylesheets | 72 KB | |

### Work per frame, High quality, 1280 × 800

| Scene | Draw calls | Triangles | Uploaded | Live buffers |
| --- | ---: | ---: | ---: | ---: |
| Home, top of page | 73 | 550,000 | 2.9 KB | 129 |
| Gravity lab, start | 37 | 73,500 | 0 | 77 |
| Gravity lab, 28 spheres | 76 | 243,900 | 0 | 157 |
| Gravity lab, deep space | 44 | 107,800 | 0 | 86 |
| Collision lab, after a launch | 58 | 1,158,100 | 51.1 KB | 154 |
| Collision lab, cradle | 47 | 66,100 | 2.1 KB | 120 |
| Orbit lab, start | 37 | 39,000 | 28.1 KB | 56 |
| Orbit lab, eight probes | 61 | 39,100 | 73.1 KB | 104 |
| Universe, overview | 39 | 127,700 | 0 | 79 |
| Universe, black hole | 19 | 3,000 | 0 | 32 |
| Contact | 14 | 4,200 | 0 | 84 |

### Lighthouse, local server, software WebGL

| Page | Device | Performance | Accessibility | Best practices | SEO | CLS |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Home | Mobile | 36 | 100 | 100 | 91 | 0.026 |
| Gravity lab | Mobile | 61 | 100 | 100 | 91 | 0.034 |
| About | Mobile | 100 | 100 | 100 | 92 | 0.028 |
| Contact | Mobile | 43 | 100 | 100 | 91 | 0.030 |
| Home | Desktop | 50 | 100 | 100 | 91 | 0.129 |
| Gravity lab | Desktop | 53 | 96 | 100 | 91 | 0.077 |
| Experiments | Desktop | 96 | 100 | 100 | 91 | 0.109 |
| About | Desktop | 99 | 100 | 100 | 92 | 0.074 |

Performance on pages with 3D is dominated by software rendering on the processor. Total blocking time there reaches minutes, which no device with a GPU would show. Pages without 3D score 96 to 100 on the same machine.
