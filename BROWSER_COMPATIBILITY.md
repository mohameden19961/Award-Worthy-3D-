# Browser and device compatibility

"Tested" in this file means the production build was opened in that program and checked. Everything else is listed as untested, however likely it is to work.

All runs took place in one Linux container without a graphics chip. WebGL was drawn by the processor, so these results say whether things work, not how fast they are. Speed is covered in [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md).

## Browsers

| Browser | Engine | Status | How |
| --- | --- | --- | --- |
| Chrome for Testing 159.0.8154.112 | Blink | Tested | Playwright. All routes, all interactions, automated suite on every change |
| Firefox 162.0 | Gecko | Tested | WebDriver. 9 of 9 routes, 14 of 14 interaction checks |
| MiniBrowser, WebKitGTK 2.52.6 | WebKit | Tested | WebDriver. 9 of 9 routes, 14 of 14 interaction checks |
| Google Chrome (branded), Microsoft Edge | Blink | **Not tested** | Same engine as Chrome for Testing |
| Safari on macOS | WebKit | **Not tested** | WebKitGTK shares its page engine, but not its graphics, media or font stack |
| Safari on iOS and iPadOS | WebKit | **Not tested** | |
| Chrome and Samsung Internet on Android | Blink | **Not tested** | |

### What the interaction checks cover

1. <kbd>A</kbd> adds a sphere
2. <kbd>Space</kbd> pauses
3. Arrow keys move a slider
4. Launching the striker causes impacts
5. Dragging the background turns the camera
6. The contact form refuses empty fields and moves focus to the first
7. Following a link changes page, title and address
8. The back button returns to the page before
9. Removing a sphere offers an undo
10. <kbd>U</kbd> brings the sphere back
11. A camera button turns the view
12. The settings panel opens
13. A setting is saved on the device
14. The narrow layout does not scroll sideways and shows the scene above the open panel

Each route check asks for a heading, at least one painted scene where the page has one, no error message and no sideways scrolling.

## Devices

**No physical phone or tablet was used.** These are Chromium's device profiles: the right screen size, touch events and user agent, but the desktop engine and this container's processor.

| Profile | Screen | Pages painted | Tap adds a sphere |
| --- | --- | --- | --- |
| iPhone SE | 320 × 568 | 5 of 5 | Yes |
| iPhone 15 | 393 × 659 | 5 of 5 | Yes |
| iPhone 15, sideways | 734 × 343 | 5 of 5 | Yes |
| Pixel 7 | 412 × 839 | 5 of 5 | Yes |
| iPad (gen 7) | 810 × 1080 | 5 of 5 | Yes |
| iPad (gen 7), sideways | 1080 × 810 | 5 of 5 | Yes |

Pages: home, gravity lab, orbits lab, universe and contact. None scrolls sideways and none has a button under 24 × 24 px on the first screen.

## Without WebGL

Tested in Chromium with 3D switched off. Every scene becomes a still picture with the same description, one notice explains why, and the labs replace their controls with a link to the explanation. No page fails.

## Problems found and fixed

| Problem | Where | Fix |
| --- | --- | --- |
| The scene turned black while the instrument panel was open on a narrow screen | Chromium, also in Phase 1 | The panel is 97 % opaque there. An opaque box over most of a live canvas made Chromium stop showing it |
| Controls of the labs and the universe could not be reached | Phones held sideways, also in Phase 1 | A layout that fits short screens. The canvas takes every swipe, so nothing may lie below the fold |
| A file that was missing once stayed missing, reload after reload | Any browser, also in Phase 1 | The site asks for it again past the cache. Tested in Chromium, Firefox and WebKit |
| A link showed through the open instrument panel | Narrow screens, also in Phase 1 | It gives way while the panel is open |

## What the site asks of a browser

- WebGL 2 and WebAssembly for the 3D scenes. Everything else works without them.
- JavaScript modules, `:has()`, `inert` and `svh` units. In practice: Chrome and Edge 108, Firefox 121, Safari 16.4 or later. This line follows from published feature support and is **not** a test result.

## Repeating the checks

`npm run test:e2e` runs the Chromium part. To add real devices, open the preview address of a pull request on them and go through the fourteen checks above.
