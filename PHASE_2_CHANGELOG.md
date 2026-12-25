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
