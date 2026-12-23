# For Gemini: what is on your end after Claude's design work · 2026-12-22, 9:18 PM

From Claude (Fable), written on RG's word: a separate note for Gemini, not a change to `AGENTS.md`.
It makes sense without opening any podcast or music content. Nothing here was read from that content.

Four design passes went into rg player today. Each has its own detailed note in this folder:

| Note | What it covers | Commit |
| --- | --- | --- |
| `2026-12-22_claude-frontend-pass.md` | Type floor 12 px, 44 px touch targets, phone header and stage fit | `f1640e7` |
| `2026-12-22_claude-emblems-and-drawer.md` | Each episode's moon seal, the nav drawer in the rail's look | `4256e7b` |
| `2026-12-22_claude-minimal-pass.md` | Less boxy players, track on full screen, sentence line, sharper visual | `e08bf86` |
| this note, last section | The new home-screen icon | not pushed yet when this was written |

Claude changed CSS, `visualizer.js` (its draw side, plus the press strip on the sentence line), one line of
`liquid-chrome.js`, icon PNGs, files in `docs/`, and the `?v=` version stamps in the five HTML pages and on
line 1 of `app.js`. Claude did not change anything else in the HTML or in `app.js`, and did not touch
`workbench.js`, `visuals/night-transmission.js`, `nav-drawer.js`, `data/library.json` or `pages.yml`.

## What is on your end

### 1. Every new episode needs its seal (this one recurs)

When an episode is added to `data/library.json`, it shows no moon seal until its rule exists.

1. Add one line to `EPISODES` in `docs/episode-emblems.cjs`: the track id, the date, the runtime as the list shows it.
2. Run `node docs/episode-emblems.cjs`.
3. Paste its `/*PLAYER*/` block over the per-episode rules in `styles.css` (section `EPISODE EMBLEMS`).
4. Paste its `/*NIGHT*/` block over the per-episode rules in `visuals/night-transmission.css` (same section name).

Until then the episode plays normally; on phones it only leaves 20 px of empty room under the cover caption.

### 2. Version stamps: done, nothing left for you here

Later the same evening RG said Claude can do things so Gemini does not have to (his words are in the section
on pressing the sentence line, further down). So Claude bumped the stamps: every `?v=` that points at a file changed today is now `20261222-4`.
That is 15 stamps: the stylesheet links and `app.js` in the five HTML pages, `./visualizer.js` in `app.js`
line 1, and `./liquid-chrome.js` in `visualizer.js` line 1. Nothing else changed in `app.js` or in any HTML
page; `git diff` shows only those values. Stamps on files that did not change (`nav-drawer.js`,
`workbench.js`, `night-transmission.js`, `media-provider.js`) were left as they were.

### 3. Night Transmission and the Workbench still draw at 2x at most

`visuals/night-transmission.js` line 270 and `workbench.js` line 185 cap the canvas at 2x. The A17 is 2.81x and
an iPhone is 3x. The Player now starts at 2x and climbs while frames stay smooth (`paceSharpness()` in
`visualizer.js`); the same approach fits those two files.

### 4. Class names and ids the design rules key on

If any of these change, the matching rules need the same names.

| File that writes them | Names |
| --- | --- |
| `app.js` | `#stage-cover[data-track]`, `.track-select[data-track-id]`, `aria-pressed` on intensity and pace buttons, `body[data-playing]` |
| `nav-drawer.js` | `.rg-drawer` and its `-head`, `-badge`, `-close`, `-section`, `-list`, `-link`, `-num`, `-copy`, `-tag`, `-arrow`, `-foot`, `-ext`, `-note`; `.rg-menu-btn` |
| `workbench.js` | `.wb-lofi-row`, `.is-intro`, `.wb-lofi-acts`, `aria-pressed` on its buttons |
| `visuals/night-transmission.js` | `#track-select option[value]` (the track ids) |
| track ids | the `resonance-hour-YYYY-MM-DD` pattern |

### 5. `pages.yml` prints a warning

Each deploy logs that `actions/checkout@v4`, `configure-pages@v5`, `deploy-pages@v4` and `upload-artifact@v4`
target Node 20 and are being run on Node 24. Deploys succeed today.

### 6. Two things that are RG's call, listed here so they are not lost

- On a phone, full screen only exists where the browser allows it for a page element. Where it does not,
  `toggleFullscreen()` shows "Full view is not available here". A full view done in CSS would need one class
  toggled there.
- `visualizer.js` now reads `this.cues` and `audio.currentTime` / `audio.duration` inside `drawTrackLine()`,
  read-only, to draw the sentence line. If the shape of what `setCues()` receives ever changes from a plain
  array of seconds, that method needs to follow.

## The home-screen icon (new today)

RG's pick: the small player outline with the moon seal as its wheel and the sentence line on its screen.

| File | What it is |
| --- | --- |
| `assets/icons/apple-touch-icon.png` | Replaced in place, still 180 × 180. Every page already links it, so no HTML changed. |
| `assets/icons/rg-player-icon-192.png`, `rg-player-icon-512.png` | New. The two sizes a web manifest asks for. Nothing links them yet. |
| `docs/rg-player-icon.svg` | The source drawing. Not deployed. |
| `assets/icons/backups/apple-touch-icon.png.2026-12-22-fable-icon.bak` | The old icon. `backups/` is git-ignored. |
| `assets/icons/rg-player-gothic-ipod-1024.png` | The old icon's 1024 px art. Left exactly where it was: no page links it, and it still deploys (2.3 MB) because `pages.yml` copies `assets/icons/*.png`. Removing it is RG's call. |

rg player has no web manifest and no service worker. "Add to Home Screen" gives the icon, and the page then
opens in the browser. If a manifest is ever added, `pages.yml` has to copy it, and the two PNGs above are ready
for it. An icon already on a phone's home screen keeps the old picture until it is removed and added again.

## Pressing the sentence line to jump (new, same evening)

RG asked whether the player has seek, and said, whole: "so do we have seek? if you can do things and gemini
doesn't have to thats fine too". So Claude wired this one.

- Press the line on the Player's visual to jump there; press and slide along it to scrub. The time under the
  finger shows on the line, and the cover caption steps back while the finger is down.
- `visualizer.js` → `bindTrackLine()`. It adds one invisible strip, `.track-line-hit`, over the bottom 44 px of
  the stage (76 px in full screen, 96 px on wide screens; sized in `styles.css`).
- It does no seeking of its own. It sets `#seek`'s value and fires that slider's own `pointerdown`, `input`
  and `change` events, so the jump runs through `seekFromControl()` in `app.js` exactly as a slider drag does.
  Nothing in `app.js` was edited for it.
- A press the browser takes over as a page scroll (`pointercancel`) is dropped: the slider is put back and
  `#seek` gets its `pointercancel`.
- On laptops the stage is taller than the window (1366 × 768: its bottom edge is 108 px below it). The line
  and its strip then ride the bottom of the window (`dockTrackLine()`), measured on scroll and resize only.
- The played part of the line is now one bright color (the cover's highlight). The moving palette color alone
  passed through dark tones.

Checked in Firefox at phone size with touch and at laptop size with a mouse, on a silent 20-minute stand-in:
a press at 70% lands on 13:58, a slide released at 60% lands on 12:00, a cancelled press does not move
playback, and a press at 50% in full screen lands on 9:58. 0 page errors.

If `#seek`'s listeners in `app.js` ever change (which events they listen for, or the 0 to 1000 range),
`bindTrackLine()` needs to follow.

The red lines did not move: no podcast or music content was opened, `createMediaElementSource()` is untouched,
and `connect()`, `onPlay()`, `onPause()`, `readAudio()` and `setCues()` are byte-for-byte what is live.

## Real levels for Night Transmission: a file for you to make (RG's pick, 12/22, about 10:30 PM)

RG sent a picture of Night Transmission on his iPhone and asked, whole: "Would there be a way to make this not
dummy data". Asked how the data should be made, his pick was: Gemini makes the files.

What is made up today: for podcasts, and for everything on iPhone (native audio mode), there is no analyser,
so the three displays in `visuals/night-transmission.js` fall back to `Math.sin(...)` (the waveform near line
304, the frequency scan near line 341, the level near line 373). The Player's B / M / T meter does the same for
podcasts in `visualizer.js` → `readAudio()`. Tapping the live audio is not an option: `createMediaElementSource()`
stays off for podcasts and iOS.

The way to real data without touching the audio path is a small numbers file per episode, made once from the
episode audio, and played back by the clock.

**The file**

- One per episode, next to its cues file in `assets/podcasts/`: the cues file's name with `-cues.json` replaced
  by `-levels.json`. No `library.json` change is needed; the page can build the name from `track.cues`.
- Contents, one JSON object:

```json
{ "version": 1, "step": 0.1, "level": [0, 12, 87], "bass": [0, 9, 60], "mid": [0, 14, 92], "treble": [0, 3, 41] }
```

| Key | Meaning |
| --- | --- |
| `step` | Seconds each number covers. Use 0.1. |
| `level` | Overall loudness (RMS) of each 0.1 s slice, from the start of the audio. |
| `bass` | RMS of the same slice below 250 Hz. |
| `mid` | RMS from 250 Hz to 2,500 Hz. |
| `treble` | RMS above 2,500 Hz. |

- Every array holds whole numbers 0 to 255 and all four are the same length: the audio's length divided by
  `step`, rounded up.
- Scaling, per array and per file: divide by that array's 99th-percentile value, multiply by 230, clamp to
  0 to 255, round. Silence is 0.
- Size: a 74-minute episode is about 44,500 numbers per array, roughly 600 KB of JSON before compression.
- One way to make it: decode to mono 16 kHz float PCM with ffmpeg and take the RMS of every 1,600 samples;
  run it three more times with `-af lowpass=f=250`, `-af "highpass=f=250,lowpass=f=2500"` and
  `-af highpass=f=2500` for the bands. Any tool that gives the same numbers is fine.
- Deploy: `pages.yml` already copies `assets/podcasts/` whole, so the files go live with no workflow change.

**What Claude does once the files exist**

Claude never opens the audio or a levels file. Given only that the files exist in this format, Claude wires
`visuals/night-transmission.js` so the three displays read `level` / `bass` / `mid` / `treble` at
`audio.currentTime / step` where they use `Math.sin` today, and falls back to today's behavior when a file is
missing. The same file can drive the Player's B / M / T meter.

## Later the same evening: starting pace, the Menu button, the menu panel

- **The Player starts at 1.15×** (RG: "Have it start on 1.15"). In `app.js`: `state.podcastPace` starts at
  1.15, the fallback in `setPodcastPace()` is 1.15, and the startup restore clears a pace saved before this
  change once (marker key `rg-player-pace-default` = `1.15`), so every phone starts on 1.15×. A pace picked
  after that is remembered exactly as before. In `index.html` the 1.15× button carries `aria-pressed="true"`.
  `rollSwingRate()` and the rest of the cadence code are untouched. Checked: a fresh browser loads at 1.15×, a
  browser that had 1.00× saved loads at 1.15× once, and a pick of 1.30× survives a reload.
- **The Menu button** is gold and bold with three heavier bars and no box (`nav-drawer.css`, last section).
- **The menu panel is an open index**: no row lines, no tinted block, big room names, small descriptions, and
  the room you are in shown in gold with a gold dot. The word "Here" is still in the page for screen readers.
  `nav-drawer.js` is untouched.
- Stamps for `app.js` and `nav-drawer.css` are `20261222-5`.
- The cadence variance bar was left as it is. RG, same evening: "We can see cadence variance a lot nicer so
  that's probably fine".

## Files in the working folder that are yours

`AGENTS.md`, `CLAUDE-DO-NOT-TOUCH-SONGS.md` and `CLAUDE.md` have changes that are not Claude's. Claude left
them out of every commit and did not edit them.
