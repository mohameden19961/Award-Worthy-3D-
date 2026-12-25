# Phase 2 changelog

Changes made after the [technical audit](PHASE_2_AUDIT.md), stage by stage. Finding numbers such as `A1` refer to it.

## Stage 2. Architecture and reliability

- **Navigation follows the last click (`A1`).** A destination chosen during a page change replaces the previous one. The state of a transition is always cleared, even after an error.
- **Stale tabs repair themselves (`A2`).** When a page file is missing after a new release, the page reloads once. A record in session storage prevents a loop. Errors are logged with their component stack.
- **Simulation errors reach the error screen.** An exception in the frame loop used to repeat on every frame with no message. It now shows "The simulation stopped" with a retry button.
- **Experiments live in the address (`A3`).** World, study, set-up, orbital speed and selected object survive a refresh and can be shared. Defaults are left out, and entries are replaced so Back still leaves the page.
- **Nothing gets lost in the gravity lab (`P2`, `P5`).** A sphere that leaves the arena, or whose state stops being a number, is put back above the platform and a message says so. Repeated pushes stop at 22 m/s, the limit that throwing by hand already had.
- **Hidden parts are really hidden (`X2`, `X5`).** The page is inert behind the loading screen and behind the mobile menu.
- **One table describes the pages.** `src/data/site.ts` feeds the router, document titles and, later, the static HTML heads. The circular import between header and menu is gone (`A4`).
- **Linting (`A5`).** `npm run lint` runs Oxlint with the React hooks, accessibility and import-cycle rules. Rules written for the React Compiler are off, because Three.js objects are mutable by design and the project does not use that compiler.
- **Tests:** 44 to 70. New ones cover transitions, error recovery, addresses, notices and the simulation guard.

## Stage 3. Rendering and physics

Rendering:

- **Hidden scenes no longer draw (`R1`).** A section that only shared an edge with the window counted as visible. On the home page this rendered a second scene behind the first one, on every frame.
- **Light trails cost what they show (`R2`).** Only live exposures are kept and drawn. They fade in the shader, so data is sent when a flash happens and not on every frame. They now live in simulated time: they lengthen in slow motion and hold still when the lab is paused.
- **One draw call for all spheres** in the gravity lab. Picking uses an exact ray and sphere test instead of a search through triangles.
- **Four quality tiers (`R3`):** Ultra, High, Medium and Low, chosen from the device and then corrected by measured frame times, in both directions. A tier that proved too slow is never tried again. The rules are in `src/lib/governor.ts`, with tests.
- **Shadows follow the tier (`R6`),** and so does the detail of every sphere.
- **Shapes and finishes are shared (`R8`)** in the collision lab, one copy on the graphics card for each.
- **Buffers are sent only after a change (`R7`):** trails, impact rings, marble colours, and the predicted orbits, which keep their shape until something disturbs them. A paused orbit lab sends nothing.
- **Pages no longer wait for 3D.** Three.js, the scenes and the physics engine load behind the text of the home and contact pages. The laboratories still wait, because there the scene is the page.
- **The physics engine is a `.wasm` file (`R5`)** that compiles while it downloads, instead of base64 text inside JavaScript. `scripts/rapier-wasm.ts` does this at build time and stops the build if the bytes ever differ from the package's embedded copy.

Physics:

- **Motion is drawn between steps (`R4`).** Every body is interpolated between its last two states, with position and rotation. Slow motion no longer stutters, and displays above 60 Hz get a new picture on every frame.
- **Same physics on every device.** All laboratories run 240 steps a second at every quality setting. A step with 28 spheres takes about 0.06 ms, so there was no reason to lower it.
- **A slow device runs in slow motion** instead of falling further and further behind: stepping may use at most 10 ms of a frame.
- **Orbits keep their energy (`P4`).** Velocity is stored half a step behind position, as the leapfrog method requires, and corrected whenever it is read.
- **Newton's third law holds at any distance (`P1`).** Both bodies of a pair now use the same softening.
- **No more "Infinity" (`P3`).** With the star's gravity at zero, paths are straight lines and say so. A probe let go at rest falls straight in instead of "Escaping", and so does a fast one aimed at the star.
- **One engine start.** Two scenes starting at once could have initialised the engine twice.
- **Fewer objects in the loop (`R9`).** Force calculations reuse their storage, and the energy meter reads each state once instead of twice.
- **Tests:** 70 to 118. New ones run the real engine at the limits of the controls: the lightest and heaviest spheres thrown at full speed under 30 m/s², a mass ratio of 48, orbits up to eccentricity 0.82 over ten laps, and paths without a conic section.

One existing test changed: the check that internal forces cancel now calls the new function and compares bodies of different sizes, which the old formula would have failed.

## Stage 4. Interface and design system

- **Settings (`R3`, `X1`).** A panel in the header holds picture quality (Auto, Low, Medium, High, Ultra), impact sounds and single-key shortcuts. It reports the tier in use and the measured frame rate, and says so when no graphics chip is available. Choices stay on the device.
- **Tokens (`U1`).** Interface text sizes, radii, outlines, durations, veils and the "steel" of draggable handles are now tokens, used in 34 stylesheets. Display sizes fitted to their words stay as they are. Pictures of nine pages at two widths, before and after, differ only where near-identical text sizes were merged.
- **States on the scene (`U2`).** Paused and slow motion are shown on the scene itself. An empty gravity lab says so and offers to bring the spheres back.
- **Undo.** Removing a sphere or probe can be undone with a button or <kbd>U</kbd>. It returns where it was, with the speed it had.
- **Losses are explained.** When planets or probes hit the star or leave, a message names them. Several at once share one message.
- **Sliders answer the keyboard at a useful pace.** An arrow key moves a hundredth of the range. The gravity slider needed 3,000 presses from end to end and now needs 100. Shift gives the fine step back.
- **Shortcuts survive a click on a slider.** After any slider or option had been used, no shortcut worked until something else was clicked. A focused control now keeps only the keys it uses itself.
- **Buttons keep the keyboard's place.** Buttons that become unavailable after use stay focusable, so focus no longer drops to the top of the page.
- **Focus rings follow the shape** they surround, everywhere.
- **On phones and tablets,** a link no longer shows through the open instrument panel, and messages appear above it.

## Stage 5. Accessibility

Automated tools had found one rule to fix. Checking by hand and by measurement found more.

- **Everything a drag or pinch does has a button.** Turn and zoom the camera in all three labs and in the universe, push the picked sphere in four directions, launch a probe at the chosen speed. Before, pinching was the only way to zoom on a phone.
- **Labs report what happens (`X4`):** landing times of a finished drop test, the outcome of a launch once everything rests, which body was picked, which bodies were lost.
- **Look back in the energy chart and change the previews from the keyboard (`X6`).** Both are real sliders under the picture, so touch and screen readers get them too.
- **Slider marks are 24 px high (`X3`).**
- **Less motion.** A switch in Settings, beside the system preference. It also stills what moves by itself: the hero's orbiting objects, the previews, spinning planets and twinkling stars.
- **Contrast on 3D scenes, measured from pixels.** Labels in the labs had 2.8:1 against the blue sky and planet names 2:1 in front of the Sun. They now pass 4.5:1 in every view measured.
- **High-contrast themes.** Slider handles, switches and selected options disappeared in forced colours. They are drawn with system colours now.
- **Phones held sideways.** The labs and the universe were taller than the screen while the canvas took every swipe, so their controls could not be reached. The layout now fits.
- **The scene no longer turns black behind the open panel on phones.** Chromium stopped showing the canvas once an opaque panel covered most of it. This was already so in Phase 1.
- **Buttons in the instrument panel keep their height** instead of being squeezed when the panel is full.

## Stage 6. Browser and device compatibility

- **Firefox 162 and WebKitGTK 2.52.6** ran every route and fourteen interaction checks. Six emulated phones and tablets ran five pages each, by touch. What was and was not tested is in [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md).

## Stage 7. Testing and security

**Tests (`T1`, `T2`).** From 44 to 183 unit, component and lab tests, plus 48 browser tests on the production build. A workflow runs all of them on every push.

The new tests found defects that reading had not:

- **A failed engine download was repeated without end.** With the physics file unreachable, a lab asked for it thousands of times in twelve seconds and never showed an error. A failure is now remembered: one request, a message, and a button to try again. This was a regression of Stage 3, where the engine became a file of its own. Phase 1 showed an error page.
- **An address could crash a lab.** `?world=__proto__` passed the check for known worlds.
- **Buttons that change their name lost the keyboard focus**, because React rebuilt them. "Launch a probe" and "Cancel launch" are now one button.
- **The falling curtain swallowed clicks** on links it had not reached yet, so part of `A1` was still open for people using a mouse.
- **The universe page had no title in its outline** while an object was open.
- **Very slow devices waited behind the curtain.** GSAP counts frames instead of time once a frame takes over half a second. Drawing about one frame every two seconds, the Phase 1 build had not changed page after 40 seconds. It now takes under 5. GitHub's test machine, which has no graphics chip, showed this.

**Security (`S1`, `S2`).**

- A Content Security Policy that allows nothing except this site's own files, WebAssembly, and embedded images. No other site may frame the pages, and no form may be sent anywhere. Chromium, Firefox and WebKitGTK report no violation on any page.
- `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and `Cross-Origin-Opener-Policy`.
- `npm run preview` sends the same headers, so every browser test runs under them.
- `npm audit`: no known vulnerability, in production or development packages.
- The footer's GitHub link opens this repository. The other three networks still open their front pages: only the owner can provide real addresses.

These headers protect visitors in their browsers. There is no server code, so there is no server-side security to claim.

**First download, 27 kB lighter.** GSAP loads with the first page change instead of with every page. Fonts are no longer embedded in the stylesheet, which went from 14.4 to 5.6 kB.

## Stage 8. Search, loading and documentation

- **One HTML file per page (`E1`),** written by `scripts/pages.ts` from the same table the router uses: title, description, canonical address and link preview with full URLs. While someone moves through the site, the same details follow, so sharing a page shares that page.
- **`robots.txt`, `sitemap.xml` and a 404 page with status 404 (`E2`).** Only real pages answer with 200.
- **A touch icon and a manifest (`E3`).**
- **Each HTML file asks at once for everything its page needs:** the two typefaces, its scripts and styles, and for a lab the physics engine. They used to be discovered one after the other.
- **The loading screen counts the time already waited.** On a slow line it stayed a full second after everything had arrived.
- **Headlines form in place (`R10`).** Letters still gain mass, but each stands in its final position from the start instead of pushing the line along. On a desktop, layout shift fell from between 0.08 and 0.11 to 0.03 on every page.
- **Tried and dropped:** holding the 3D code back until the text had arrived. It changed neither the time to read the page nor the time to the scene, because the text no longer waits for anything.
- **[PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md)** compares both versions: loading, bundle, work per frame, memory, Lighthouse and physics.
- **README** with installation, development, production build, architecture, tests, quality settings and limits.

## Stage 9. Production

- **Two builds are checked:** the normal one, and one for static hosts without rewrites (`VITE_ROUTER=hash VITE_BASE=./`).
- **Before `main` moved,** the same commit passed types, lint, unit tests, build and browser tests on GitHub, and Vercel built its preview.
- **The live site was then checked:** all 8 pages answer 200 with their own title and canonical address, an unknown address answers 404, and `robots.txt`, `sitemap.xml`, the security headers and the `.wasm` type are right. In Chromium, every 3D scene appeared, a sphere could be added, navigation and the back button worked, and the console stayed free of errors.

## After the release

**A visitor saw "This page didn't load", and reloading did not help.**

- **Cause.** Files under `/assets/` are kept by browsers for a year. The server sends the same rule with a "not found". A file that was missing once, most likely while a release was going out, stayed missing in that browser, and a normal reload never asked for it again. The report could not be traced for certain, but the same screen was reproduced this way.
- **Fix.** When a file is missing, the site checks each of its files, asks again for the broken ones past the browser's cache, and reloads once. The "Reload the page" button does the same. See `src/lib/recover.ts`.
- **The same for the first files.** If the main script or style sheet was missing, the page stayed empty or unstyled, without a word. `public/recover.js` covers that. It has no yearly rule, so it cannot get stuck itself.
- **Tests.** `e2e/stale.spec.ts` breaks a page, a part of a page, the main script, the main style sheet, a scene and the physics engine, with the headers of the live site and a working browser cache. The earlier tests could not see this, because Playwright switches the cache off when it breaks requests. Firefox and WebKit recovered in all six cases too.
- **Also corrected.** The first check of the live site had only used low quality. All 8 pages were opened again as a visitor gets them, without errors.

**The ship on the About page moved in jumps.** Reported by a visitor, and present since Phase 1. Measured frame by frame on a 1920-pixel window:

| Moment | Biggest step in one frame, before | After |
| --- | ---: | ---: |
| An answer is given: the ball | 106 px, ahead of the mast, where it hung in the air until the ship caught up | 8 px, the speed of the fall |
| From the shore to the deck, or back | 393 px, the whole way at once | 11 px |
| Ask me again: the ship | 395 px | 14 px |
| Ask me again: the ball | 601 px | 23 px |

- The camera now comes to rest before the release, the ball stays beside the mast and hops once on the deck, and the ship slows to a stop where the curve ends. A new try carries the ball back up. From the deck, the sea keeps passing.
- The motion lives in `src/components/about/voyage.ts`, apart from the drawing. `tests/voyage.test.ts` and `e2e/ship.spec.ts` fail if anything jumps.
