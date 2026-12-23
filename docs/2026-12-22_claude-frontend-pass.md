# Frontend pass — 2026-12-22 (Claude Fable, design lane only)

RG's ask: "do frontend pass". Done inside CLAUDE.md's lane. Not pushed (RG decides every push).

## What was touched

Five stylesheets, nothing else:

- `styles.css`, `workbench.css`, `nav-drawer.css`, `visuals/visuals.css`, `visuals/night-transmission.css`

Not touched: every HTML page (0 edits, so every id, data attribute, ARIA hook, `<script>` and `<link>` is as it was),
`app.js`, `workbench.js`, `visualizer.js`, `liquid-chrome.js`, `nav-drawer.js`, `visuals/night-transmission.js`,
`data/library.json`, the Pages workflow.

Not read, not listed, not probed: `assets/podcasts/`, `assets/resonance/`, any audio file. The preview server used
for this pass (`C:\tools\rg-player-preview\preview-server.cjs`) never opens those folders: it answers the browser
with stand-ins made inside the script (a plain cover, one second of silence, a short list of numbers).

Backups, made before the first edit: `backups/*.2026-12-22-fable-pass.bak` (3 files) and
`visuals/backups/*.2026-12-22-fable-pass.bak` (2 files).
Undo everything: copy those five back over the live files, or `git checkout -- styles.css workbench.css nav-drawer.css visuals/visuals.css visuals/night-transmission.css`.

## What changed

1. **Type floor.** 75 rules set type between 7 and 11.5 px. They were lifted in place: 7–9.9 px → 12, 10–11.9 px → 13
   (the ffmpeg command block → 12). Tracking on the uppercase labels that grew most was eased by about a third.
2. **Everything else** is one marked section at the end of each file: `FRONTEND PASS · 2026-12-22`.
   - Player masthead: the archive tally shows only where it fits on one line (1680 px and up). On phones the
     room's subtitle has its own full line under the bar (it used to end in "…").
   - Player stage: the cover is a true square on iPhones (WebKit drew the frame 14 px taller than wide). On phones
     one size, `--cover`, drives the cover, its anchor and the stage height, so the cover sits clear of the control
     row. The caption may run wider than the cover; on phones it shows the release line only (the date is the big
     title right under the stage; both lines return in the full visualizer view). Upright tablets get a stage
     sized to the screen with a cover to match.
   - The Episodes pill draws as a list (dot + line), so it no longer looks like a second Menu button.
   - Rail: 304 px wide on desktop so the NEW pill isn't clipped; the rail foot stacks.
   - Footer: three parts on one grid row on desktop; "M4A · No tracking" never splits or runs into the line
     before it.
   - Workbench: long song titles wrap; Intro / Outro / play, presets, pickers and footer links are 44 px or more
     on touch screens; the pickers use 16 px there so iOS Safari doesn't zoom the page when one opens.
   - Night Transmission: on phones and upright tablets the play dock sits right under the title (CSS `order`,
     the markup is unchanged); the source note is sized to read as a note; sliders have a 44 px grab area.
   - Touch: every control is at least 44 px on phones, tablets and any touch screen. Sliders keep their look and
     gain a 44 px grab area and a slightly larger thumb.
   - Keyboard: the visual picker and selects show the same focus ring as buttons. The drawer honors
     reduced motion on the visuals rooms too.

## Measured (5 rooms × 7 screen sizes: 375, 384, 393, 430, 800, 1366, 1920)

| | before | after |
| --- | --- | --- |
| labels under 12 px (sum over all sizes) | 865 | 0 |
| touch targets under 44 px | 224 | 0 |
| text cut off with "…" | 10 | 0 |
| wider than the screen | 0 | 0 |
| page errors | 0 | 0 |

Also checked by hand in WebKit at iPhone size and Firefox at laptop size: picking an episode, the visual picker,
Liquid Chrome, pace and intensity buttons, and the drawer in all five rooms.

## For Gemini (your lane, not touched)

- The pages still link the stylesheets with `?v=20261222-3`. A bump when you next touch the pages makes phones pick up
  the new CSS right away (without it, GitHub Pages' 10-minute cache does it).
- Night's play dock moves with CSS `order` only. If you'd rather it move in the markup too (keyboard order then
  matches the screen), that's a three-line move of `<section class="transmission-player">`.
- Correction, so nobody chases it: an earlier read of the bare GitHub copy said the lo-fi artwork 404s on the live
  site. It doesn't. `pages.yml` copies `resonance/audio` and `resonance/artwork` in from the archive checkout at
  deploy. Nothing to do there.
