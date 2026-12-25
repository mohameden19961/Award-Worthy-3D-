# Accessibility report

GRAVITY LAB teaches with moving 3D scenes. This report says what people get who cannot see those scenes, cannot drag, or cannot bear the motion, how that was checked, and what is still missing.

The target is WCAG 2.2, level AA. This is a self-assessment, not a certification. **No one who depends on assistive technology has tested the site, and no screen reader was run.** Both would find things that this work did not.

## How it was checked

| Method | Scope | Result |
| --- | --- | --- |
| axe-core 4.14.1, WCAG 2.0 to 2.2 A and AA rules | All 8 pages, 1280 × 800 and Pixel 7. Runs on every push | 0 violations |
| axe-core with things open | Settings, mobile menu, instrument panel on a phone | 0 violations |
| Contrast measured from screenshots | Text over 3D scenes, which axe cannot judge. `/`, `/about`, `/experiments`, `/universe` and all labs at 1280 px; gravity and orbits at 390 px | All text at or above its limit after the fixes below |
| Tab key through whole pages | 7 pages: does every stop show itself, unobstructed? | Yes |
| Reflow at 320 px | All pages | No sideways scrolling, nothing cut off |
| Reduced motion, compared frame by frame | Home, experiments, universe, about | Still, except 0.12 to 0.17 % of the pixels of the home scene |
| High-contrast mode, light and dark | Gravity lab, by eye | Controls visible and distinguishable |
| Lighthouse accessibility | Home, gravity lab, experiments, about, contact, on phone and desktop | 100 on all ten |

## What the site offers

### Without seeing the scene

- Each canvas is an image with a description that follows the state: which world, how many spheres.
- Everything a lab measures is text: speed, energy, impacts, distance, eccentricity.
- Events are announced: the landing times of a drop test, the outcome of a launch, which body was picked, removed, or lost.
- The page below each lab explains the same physics in words, and the universe page has a table with all its figures.
- Without WebGL, each scene is a still picture with the same description.

### Without a mouse

| Dragging or clicking | Button | Key |
| --- | --- | --- |
| Turn or zoom the camera | Camera row | <kbd>+</kbd> <kbd>−</kbd> |
| Throw a sphere | Push it: left, right, up, toward you | Arrow keys |
| Pick a body | Previous, next | <kbd>[</kbd> <kbd>]</kbd> |
| Drop a sphere or an object | Add a sphere, Place it | <kbd>A</kbd>, <kbd>P</kbd> |
| Aim a probe | Launch a probe at this speed | <kbd>Enter</kbd> |
| Look back in the energy chart | A slider under the chart | Arrow keys |

- Sliders are native. An arrow key moves a hundredth of the range, <kbd>Shift</kbd> gives the fine step.
- Single-key shortcuts can be switched off in Settings and beside each lab's list of keys (WCAG 2.1.4). They never fire while someone types, and a focused control keeps its own keys.
- Buttons that cannot act right now stay focusable and say why, for example "The lab is full".
- Removing something can be undone for 25 seconds, with a button or <kbd>U</kbd>.

### With less motion

The system preference is respected, and Settings has a switch for this site alone. Then pages change without the curtain, headings do not animate, the camera jumps instead of gliding, planets do not spin and stars do not twinkle. A lab still moves, because that is its content. It can be paused at any time.

### Moving through the site

- A skip link, one `main`, one `h1` per page, and headings in order.
- After a page change the focus moves to the new page and its name is announced.
- Settings closes with <kbd>Escape</kbd> and returns the focus. The mobile menu does the same and keeps the page behind it out of reach.
- Errors in the contact form name the field and the remedy, and focus goes to the first.

## Problems found and fixed

| Problem | WCAG | Fix |
| --- | --- | --- |
| Lab labels had 2.8 to 3.7 : 1 against the blue sky | 1.4.3 | A lighter colour for text on scenes |
| Planet names had 2 : 1 in front of the Sun | 1.4.3 | A dark veil behind each name |
| Zooming on a phone was only possible by pinching, throwing only by dragging | 2.5.1, 2.5.7 | Buttons |
| Slider marks were 18.4 px high | 2.5.8 | 24 px |
| Shortcuts could not be switched off | 2.1.4 | A setting |
| <kbd>Tab</kbd> reached the page behind the loading screen | 2.4.3, 2.4.11 | The page is inert until it is ready |
| The energy chart and the previews answered only to a pointer | 2.1.1 | Real sliders |
| The scrolling panel on phones could not be reached with a keyboard | 2.1.1 | Focusable region with a name |
| Results were visible only in the scene | 1.1.1, 4.1.3 | Announcements |
| Slider handles, switches and selected options vanished in high-contrast mode | 1.4.11 | System colours |
| "Launch a probe" lost the focus when it became "Cancel launch" | 2.4.3 | The button is kept, only its name changes |
| The universe page had no `h1` while an object was open | 1.3.1 | It keeps its title in the outline |

## Known limits

- **Not tested:** NVDA, JAWS, VoiceOver, TalkBack, switch control, voice control.
- **Text spacing (1.4.12).** With the letter spacing that criterion describes, the largest headlines, which are fitted to the width of the window, run past the edge. Their words stay available to screen readers and in the page title. All other text adapts.
- **The home scene is not completely still** under reduced motion. Between 0.12 and 0.17 % of its pixels change from frame to frame. The cause was not found.
- **The mobile menu is a disclosure, not a dialog.** The page behind it is inert, which has the same effect. It is not marked `aria-modal`, because the button that closes it stays in the header, outside the panel.
- **The field of needles on the experiments page answers only to a pointer.** It has a description, and it shows nothing that the gravity lab does not explain in words.
- **English only.**
