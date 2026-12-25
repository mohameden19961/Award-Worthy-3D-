# Performance report

Phase 1 (`48e65b7`) against Phase 2, both built for production and measured on the same machine on the same day, 25 December 2026.

**The target of 60 frames a second on a capable desktop is not verified.** The test machine has no graphics chip: its processor drew every pixel. Frame rates below say how the two versions compare there, and nothing about a real computer. To check yours, open Settings on the site, which shows the measured frame rate.

- [In short](#in-short)
- [Test environment](#test-environment)
- [Loading](#loading)
- [Bundle](#bundle)
- [Work per frame](#work-per-frame)
- [Frame times on this machine](#frame-times-on-this-machine)
- [Memory over a long session](#memory-over-a-long-session)
- [Lighthouse](#lighthouse)
- [Accuracy of the physics](#accuracy-of-the-physics)
- [What limits these numbers](#what-limits-these-numbers)

## In short

| | Phase 1 | Phase 2 |
| --- | ---: | ---: |
| Home page can be read, slow 4G | 10.3 s | 3.7 s |
| Physics engine, compressed with Brotli at its strongest | 615 KB | 450 KB |
| Draw calls, top of the home page | 73 | 29 |
| Triangles, collision lab after a launch | 1,158,000 | 228,000 |
| Sent to the GPU per frame, orbit lab paused | 28.1 KB | 0 |
| Layout shift, home page on a desktop | 0.124 | 0.039 |
| Worst energy error, orbit of eccentricity 0.75, ten laps | 5.5 % | 0.16 % |

## Test environment

| | |
| --- | --- |
| Machine | Linux container, 4 virtual Intel Xeon cores, 15 GB of memory, no GPU |
| Browser | Chrome for Testing 159.0.8154.112, WebGL in software (SwiftShader) |
| Server | The production build on the same machine, with Brotli and the headers of `vercel.json` |
| Lighthouse | 13.9.1 |

Counts of draw calls, triangles, bytes and buffers do not depend on the machine. Times do.

## Loading

First visit, empty cache, 412 × 823 window. The connection was limited to 1.6 Mbit/s with 150 ms of delay. The processor was not slowed. Median of three.

| Page | Can be read: Phase 1 | Phase 2 | Scene drawn: Phase 1 | Phase 2 | Downloaded: Phase 1 | Phase 2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Home | 10.3 s | **3.7 s** | 10.8 s | 8.2 s | 1,337 KB | 1,174 KB |
| Contact | 8.7 s | **3.2 s** | 8.8 s | 6.9 s | 1,207 KB | 1,016 KB |
| Gravity lab | 8.8 s | 8.3 s | 9.1 s | 8.6 s | 1,306 KB | 1,132 KB |
| Universe | 5.6 s | 5.1 s | 5.9 s | 5.4 s | 616 KB | 608 KB |

Pages with text no longer wait for their 3D scene. Laboratories still do, because there the scene is the page.

## Bundle

| File | Phase 1, raw | gzip | Phase 2, raw | gzip |
| --- | ---: | ---: | ---: | ---: |
| Rapier, script | 2,236 KB | 842 KB | 143 KB | 26 KB |
| Rapier, WebAssembly | inside the script | | 1,569 KB | 585 KB |
| Three.js and React Three Fiber | 921 KB | 243 KB | 912 KB | 240 KB |
| Shell: React, router, Framer Motion | 508 KB | 173 KB | 450 KB | 150 KB |
| GSAP | inside the shell | | 70 KB | 27 KB |
| Post-processing | 128 KB | 42 KB | 128 KB | 42 KB |
| All JavaScript | 4,167 KB | 1,430 KB | 2,104 KB | 638 KB |
| All stylesheets | 79 KB | 30 KB | 76 KB | 22 KB |

Vercel compresses less strongly than these figures: there the WebAssembly file travels as 562 KB. Browsers then keep it for a year.

GSAP now loads with the home page or at the first page change. Three.js did not get smaller: React Three Fiber registers every class of it.

## Work per frame

High quality, 1280 × 800. These counts are the same on any device.

| Scene | Draw calls: Phase 1 | Phase 2 | Triangles: Phase 1 | Phase 2 | Sent to the GPU: Phase 1 | Phase 2 | Buffers: Phase 1 | Phase 2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Home, top | 73 | **29** | 550,000 | **412,000** | 2.9 KB | 2.9 KB | 129 | 83 |
| Home, "Pick something up" | 73 | **44** | 550,000 | **98,000** | 2.9 KB | 0 | 153 | 153 |
| Home, gravity preview | 21 | 21 | 14,900 | 12,800 | 0.4 KB | 0.4 KB | 197 | 151 |
| Gravity lab, start | 37 | **23** | 73,500 | 66,400 | 0 | 1.8 KB | 77 | 51 |
| Gravity lab, 28 spheres | 76 | **23** | 244,000 | 223,000 | 0 | 1.8 KB | 157 | **51** |
| Gravity lab, deep space | 44 | **22** | 108,000 | 97,000 | 0 | 1.8 KB | 86 | 44 |
| Collision lab, after a launch | 58 | 56 | 1,158,000 | **228,000** | 51 KB | 31 KB | 154 | 101 |
| Collision lab, cradle | 47 | 46 | 66,100 | 42,300 | 2.1 KB | 1.0 KB | 120 | 120 |
| Orbit lab, start | 37 | 37 | 39,000 | 39,000 | 28 KB | **15 KB** | 56 | 56 |
| Orbit lab, eight probes | 61 | 61 | 39,100 | 39,100 | 73 KB | **40 KB** | 104 | 104 |
| Orbit lab, paused | 37 | 37 | 39,000 | 39,000 | 28 KB | **0** | 56 | 56 |
| Universe, overview | 39 | 39 | 127,700 | 127,700 | 0 | 0 | 79 | 79 |
| Universe, black hole | 19 | 20 | 3,000 | 4,400 | 0 | 0 | 32 | 36 |
| Contact | 14 | 14 | 4,200 | 4,200 | 0 | 0 | 84 | 84 |

The gravity lab sends 1.8 KB a frame that it did not send before: the places of up to 28 spheres, now drawn in one call.

## Frame times on this machine

High quality, 1280 × 800 at half resolution, over 3.5 seconds. **The processor draws these pixels, so the frame rates are far below those of any computer with a graphics chip.** Script time is the part that JavaScript takes in each frame, physics included. It is the closest to what another processor would show.

| Scene | Frames per second: Phase 1 | Phase 2 | 95 % of frames under: Phase 2 | Script, average: Phase 1 | Phase 2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Home, top | 1.7 | **4.9** | 217 ms | 3.1 ms | 2.0 ms |
| Home, "Pick something up" | 1.6 | **3.1** | 333 ms | 2.6 ms | 1.5 ms |
| Home, gravity preview | 7.4 | **16.2** | 67 ms | 0.9 ms | 0.8 ms |
| Gravity lab, start | 6.1 | 6.1 | 167 ms | 1.5 ms | 1.5 ms |
| Gravity lab, 28 spheres | 4.3 | 4.5 | 233 ms | 2.4 ms | 2.5 ms |
| Gravity lab, deep space | 7.0 | 7.6 | 133 ms | 1.9 ms | 1.8 ms |
| Collision lab, after a launch | 1.4 | **5.6** | 200 ms | 4.1 ms | 3.2 ms |
| Collision lab, cradle | 6.7 | 7.1 | 150 ms | 2.2 ms | 2.1 ms |
| Orbit lab, start | 8.8 | 8.8 | 117 ms | 1.2 ms | 1.2 ms |
| Orbit lab, eight probes | 8.4 | 8.7 | 117 ms | 1.9 ms | 1.7 ms |
| Universe, overview | 5.2 | 5.5 | 200 ms | 0.7 ms | 0.8 ms |
| Universe, black hole | 4.6 | 4.6 | 233 ms | 0.5 ms | 0.7 ms |
| Contact | 60 | 60 | 17 ms | 0.5 ms | 0.4 ms |

- Script takes 0.4 to 3.2 ms on average. A frame at 60 a second has 16.7 ms.
- After a collision launch, 5 % of frames need more than 13 ms of script here (7 ms in Phase 1). At 5.6 frames a second, each frame catches up on 16 physics steps, against 4 at 60.
- The scenes that gained most are those the audit named: the hidden second scene on the home page, and the light trails.

## Memory over a long session

Each round opens the whole site: 7 scenes, each started and thrown away. Garbage was collected before every reading. Low quality, 640 × 480.

| | JavaScript memory: Phase 1 | Phase 2 | Page elements | Event listeners | 3D contexts alive |
| --- | ---: | ---: | ---: | ---: | ---: |
| Start | 7.0 MB | 4.8 MB | 576 | 356 | 0 |
| Round 1 | 13.1 MB | 12.8 MB | 831 | 365 | 0 of 7 |
| Round 2 | 15.1 MB | 14.0 MB | 831 | 365 | 0 of 14 |
| Round 3 | 15.8 MB | 14.4 MB | 831 | 365 | 0 of 21 |
| Round 4 | not measured | 14.8 MB | 831 | 365 | 0 of 28 |

The last three columns are Phase 2. Elements and listeners stop growing after the first round and every 3D context is released. Memory still grows by about 0.4 MB a round, so this is not proof for a session of many hours.

## Lighthouse

One run per page, on this machine. Accessibility, best practices and search do not depend on speed. **Performance does, and on pages with 3D it mostly measures a processor drawing WebGL.**

LCP is when the largest text or image appears, CLS how much the layout moves.

### Phone (Lighthouse slows processor and network)

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Home | 36 → 43 | 100 → 100 | 100 → 100 | 91 → 100 | 9.2 → 5.8 s | 0.026 → 0.012 |
| Gravity lab | 61 → 61 | 100 → 100 | 100 → 100 | 91 → 100 | 0.8 → 0.8 s | 0.032 → 0.014 |
| Experiments | 91 → 94 | 100 → 100 | 100 → 100 | 91 → 100 | 3.0 → 2.8 s | 0.026 → 0.012 |
| About | 99 → 100 | 100 → 100 | 100 → 100 | 92 → 100 | 1.7 → 0.8 s | 0.028 → 0.014 |
| Contact | 43 → 54 | 100 → 100 | 100 → 100 | 91 → 100 | 8.0 → 4.4 s | 0.036 → 0.014 |

### Desktop

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Home | 51 → 63 | 100 → 100 | 100 → 100 | 91 → 100 | 1.7 → 1.2 s | 0.124 → 0.039 |
| Gravity lab | 53 → 56 | 96 → 100 | 100 → 100 | 91 → 100 | 1.7 → 1.5 s | 0.075 → 0.027 |
| Experiments | 97 → 100 | 100 → 100 | 100 → 100 | 91 → 100 | 0.6 → 0.6 s | 0.107 → 0.029 |
| About | 99 → 100 | 100 → 100 | 100 → 100 | 92 → 100 | 0.5 → 0.5 s | 0.074 → 0.028 |
| Contact | 64 → 76 | 100 → 100 | 100 → 100 | 91 → 100 | 1.5 → 0.9 s | 0.094 → 0.033 |

### The live site

Desktop, https://gravity-lab-swart.vercel.app, the same browser on the same machine, one run per page.

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Home | 65 | 100 | 100 | 100 | 0.8 s | 0.049 |
| Experiments | 99 | 100 | 100 | 100 | 0.5 s | 0.043 |
| About | 99 | 100 | 100 | 100 | 0.4 s | 0.033 |

What holds the performance score back:

- **Blocking time.** On the gravity lab it reaches 128 seconds on the simulated phone and 20 seconds on the desktop, because one software-drawn frame counts as one long task. Pages without a running scene score 94 to 100 on the same machine. Taking the 3D away would raise the score, and would remove the point of the site.
- **Largest paint on the home page.** Lighthouse estimates it for a slow connection from everything that was requested before it, scene included. The [measured time](#loading) on such a connection is 3.7 seconds.
- Runs of the home page sometimes end in a Lighthouse error (`NO_NAVSTART`) here. Those runs were repeated.

## Accuracy of the physics

Ten laps around the star in the real engine, starting at the far end of the orbit.

| Eccentricity | Worst energy error: Phase 1 | Phase 2 | Distance from the start, in semi-major axes: Phase 1 | Phase 2 |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 0.006 % | 0.003 % | 0.010 | 0.002 |
| 0.51 | 0.65 % | 0.006 % | 0.009 | 0.003 |
| 0.75 | 5.5 % | 0.16 % | 0.028 | 0.010 |
| 0.82 | 20.9 % | 0.77 % | 0.143 | 0.033 |

Most of the gain comes from reading velocity at the right moment, half a step apart from position. The other checks against theory are in the [README](../README.md) and run with `npm test`.

## What limits these numbers

- **No physical device and no graphics chip.** Frame rate, heat, battery and memory on real phones and computers are unknown.
- **One browser** for all timing. Firefox and WebKit were tested for function only, see [BROWSER_COMPATIBILITY.md](BROWSER_COMPATIBILITY.md).
- **One Lighthouse run per page.** Scores move by a few points between runs.
- **A local server,** except in [The live site](#the-live-site). The distance to Vercel's servers adds delay.

What to measure first, on a computer and a phone with a real graphics chip: the frame rate in Settings on the home page, the gravity lab with 28 spheres, the collision lab right after a launch, and the black hole.
