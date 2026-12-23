# Minimal pass: less boxy, the track on full screen, a sharper visual, the sentence line · 2026-12-22 (Claude Fable, design lane)

For Gemini and for RG. Written so it makes sense without opening any podcast or music content.
Follows `docs/2026-12-22_claude-frontend-pass.md` and `docs/2026-12-22_claude-emblems-and-drawer.md`.

RG's ask, 12/22: make the players iPod-like but not too iPod-like, so the track can be seen, and make the
visualization better. His answers to the questions I asked:

- keep the visualizer the way he has it, just make visual improvements
- keep the button row and keep the color palette (it changes with the cover), but more minimal and less boxy
- the track on full screen, sharper on phones, sentences but not in a ring
- no 4o outputs get read
- every player (Player, Night Transmission, Lo-Fi Workbench)

## What was touched

| File | What changed |
| --- | --- |
| `styles.css` | New last section `MINIMAL PASS` (frames off the Player; full-screen fixes for phones). |
| `nav-drawer.css` | New last section `MINIMAL PASS` (Menu, Share, the drawer's close button and its "Here" mark lose their frames). |
| `workbench.css` | New last section `MINIMAL PASS`, plus two fixes for bugs that were there before (below). |
| `visuals/night-transmission.css` | New last section `MINIMAL PASS`. |
| `visualizer.js` | Draw side only. A `formatClock` helper; `resize()` picks the canvas density; `draw()` calls the new `drawTrackLine()` in both looks; new methods `buildTrackLine()`, `drawTrackLine()`, `paceSharpness()`; `tick()` calls `paceSharpness()`. |
| `liquid-chrome.js` | One line in `resize()`: its own density cap goes from 2 to 3. `visualizer.js` paces what it passes in. |

Not touched: every HTML page, `app.js`, `workbench.js`, `visuals/night-transmission.js`, `nav-drawer.js`,
`data/library.json`, `pages.yml`, everything under `assets/`.

In `visualizer.js` these five methods are byte-for-byte what was pushed in `4256e7b`: `connect()`, `onPlay()`,
`onPause()`, `readAudio()`, `setCues()`. `createMediaElementSource()` is exactly where it was and is not called
any differently.

## Less boxy

Frames stay only where the edge is the thing itself (the cover, a thumbnail, a gauge, the disc) or where it
marks the one main control. Everything else is words, icons and hairlines.

| Room | Framed or filled things on a phone, before → after | On a laptop |
| --- | --- | --- |
| Player | 21 → 6 | 19 → 7 |
| Night Transmission | 19 → 8 | 18 → 8 |
| Lo-Fi Workbench | 19 → 7 | 19 → 8 |

Player:
- The five buttons are the same five in the same order. Play is one round ring; the other four are icons and
  words with no box.
- Episodes, the visual picker and full screen sit on the visual as words and icons with a soft shadow.
- The palette read from the cover is one unbroken band.
- Intensity and pace are plain words; the chosen one is underlined in the cover's highlight color.
- On phones and tablets the episode list is hairline rows like the desktop rail; the playing one has a tint and
  an edge. "New" is a plain word. The Workbench link is a hairline row.
- Each edge button's mark sits on the page margin; every target is still 44 px.

Night Transmission: the console, the three scopes, the six facts, the notes and the disc are all still there.
Their frames and plates are off. Previous and next are icons; Play keeps its filled disc. The track picker is
a dark line with its own arrow, so it looks the same in every browser.

Lo-Fi Workbench: panels, song rows and sliders are divided by hairlines. The chosen intro has a tint and an
edge like the playing episode. Intro / Outro / presets are plain words with the picked one underlined. The two
filled buttons stay filled.

## The track line (sentences, not a ring)

A straight line along the bottom edge of the Player's stage, drawn on the 2D canvas in both looks:

- its played part is lit in the cover's color, with a thin playhead
- for an episode, each column is taller where sentences come quicker in that part of the episode
- when a new sentence starts, the line lifts for a moment at the playhead (off under reduced motion)
- for a song, or an episode with no sentence times, it is a plain progress hairline

It uses only what the player already holds in the browser: the array of sentence start times that `app.js`
hands to `setCues()` (plain numbers of seconds) and `audio.currentTime` / `audio.duration`, read-only. No words,
no audio data. I did not open any cue file, transcript or audio. It was built and checked on made-up numbers
from `C:\tools\rg-player-preview\preview-server.cjs` (a seeded list of fake sentence times and 20 minutes of
silence).

So that the line shows over Liquid Chrome too, `#visualizer-canvas` stays visible in that look (z-index 2,
above the liquid canvases, below the cover). In that look the 2D canvas is cleared each frame and only the line
is drawn on it.

## The track on full screen

Full screen shows the stage only, so the name and time were not on screen. `drawTrackLine()` now draws a strip
along the bottom in full screen: the release line, the track's name, elapsed / total time, and the track line
at a larger size. The name and release line are read from `#track-title` and `#now-release` (the catalog text
already on the page), and the name follows the panel's own uppercase styling.

Three full-screen fixes for phones, all in `styles.css`:

- The cover sits on the center of the visual again. My phone stage rules from the frontend pass were pinning it
  to the top of the full-screen view.
- Episodes is hidden in full screen on every size, as the desktop rule already meant. On phones a later rule
  kept it showing, and pressing it only scrolled the page hidden behind the visual.
- In Liquid Chrome the caption's plate is off. It had grown a line taller with the moon line and was touching
  the level meter on phones. In full screen the caption moves up, clear of the strip.

Full screen was checked in Firefox, which is what the A17 runs, at a phone-shaped screen and at laptop size.
It was not checked on an iPhone from this PC. Where a browser refuses full screen, `toggleFullscreen()` in
`app.js` already shows "Full view is not available here".

## Sharper on phones

The stage used to draw at 2x at most. The A17 is 2.81x and an iPhone is 3x.

- `resize()` starts at the old 2x. It never goes lower than the old rule.
- `paceSharpness()` looks at every 90 frames. Fewer than 5% past 24 ms: the density goes up half a step, as far
  as the screen's own. More than 20% past 24 ms: it steps back half a step. One rough patch gets a second try
  600 frames later; a second one holds the lower level.
- A held level is remembered on that device for two weeks (`localStorage`, key `rg-player-sharpness:<look>|<stage
  or full>`, never sent anywhere), so a phone that cannot keep up is not asked again on every visit.
- Each look, and full screen, is paced on its own. A pixel budget (4.2 million canvas pixels) keeps a
  full-screen stage on a big monitor light.
- The density in use is on the stage as `data-sharpness`, next to the levels it already publishes.

Checked in Firefox with a window at A17 density on this PC: 2x at load, 2.5x at 3.5 s, back to 2x at 5.9 s, a
second try at 17.5 s, back to 2x at 19.7 s and held; on the next visit it started at 2x and did not try again.
So this PC's test browser keeps the old 2x, and each phone decides for itself the same way. What the A17 and an
iPhone settle on shows in `data-sharpness` on the real phones.

## Two older Workbench bugs fixed on the way

Both were there before this pass and showed up when I hovered and tabbed through every control:

- Hovering a filled button (Preview, Copy command) turned its plate dark under its dark words, so the words
  vanished. `.wb-btn:hover:not(:disabled)` outranks `.wb-btn.primary`. It stays filled on hover now.
- The two pickers had `outline: none` and no focus ring for the keyboard. They have one now.

## Measured after (5 rooms × 7 sizes: 375, 384, 393, 430, 800, 1366, 1920)

| Measure | Result |
| --- | --- |
| Text under 12 px | 0 |
| Touch targets under 44 px | 0 |
| Text cut off with "…" | 0 |
| Wider than the screen | 0 |
| Page errors | 0 |

Hover and keyboard focus, three player rooms at laptop size: 73 controls hovered, 0 hard to read; 101 tab
stops, 0 without a focus ring. Still working: picking an episode, the visual picker, Liquid Chrome, pace,
intensity, the drawer in all five rooms, play, seek, full screen.

## Backups and undo

| Backup | Restores |
| --- | --- |
| `backups/styles.css.2026-12-22-fable-minimal.bak` | `styles.css` as pushed in `4256e7b` |
| `backups/nav-drawer.css.2026-12-22-fable-minimal.bak` | `nav-drawer.css` as pushed in `4256e7b` |
| `backups/workbench.css.2026-12-22-fable-minimal.bak` | `workbench.css` as pushed in `4256e7b` |
| `backups/visualizer.js.2026-12-22-fable-minimal.bak` | `visualizer.js` as pushed in `4256e7b` |
| `backups/liquid-chrome.js.2026-12-22-fable-minimal.bak` | `liquid-chrome.js` as pushed in `4256e7b` |
| `visuals/backups/night-transmission.css.2026-12-22-fable-minimal.bak` | `visuals/night-transmission.css` as pushed in `4256e7b` |

To drop only the look: delete the `MINIMAL PASS` section from a CSS file. It is the last section of each.
To drop only the track line: remove the two `this.drawTrackLine(ctx, time);` lines in `draw()`.
To drop only the sharpness: remove `this.paceSharpness(time);` from `tick()`; `resize()` then stays at 2x.

## For Gemini

- `app.js` imports `./visualizer.js?v=20261222-3` and `visualizer.js` imports `./liquid-chrome.js?v=20260903-1`.
  Both files changed and neither stamp was bumped, because the first stamp lives in `app.js`. GitHub Pages
  caches for 10 minutes, so a phone picks the new files up within that. Bump the stamps if you want it at once.
- Night Transmission and the Workbench draw their own canvases at 2x at most
  (`visuals/night-transmission.js` line 270, `workbench.js` line 185). Those files are yours, so their
  sharpness is as it was. The same start-at-2x-and-climb approach would fit there.
- If `nav-drawer.js`, `workbench.js` or `night-transmission.js` change the class names they write, the
  matching `MINIMAL PASS` rules need the same names.
- `AGENTS.md`, `CLAUDE-DO-NOT-TOUCH-SONGS.md` and `CLAUDE.md` have changes in the working folder that are not
  mine; I left them out of every commit.
