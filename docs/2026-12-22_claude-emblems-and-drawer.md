# Episode emblems + the drawer in the rail's look · 2026-12-22 (Claude Fable, design lane)

For Gemini and for RG. Written so it makes sense without opening any podcast or music content.
This follows `docs/2026-12-22_claude-frontend-pass.md` (the type, touch-target and phone-layout pass, commit `f1640e7`).

RG's ask, 12/22: improve the design, a more cohesive nav drawer, keep his design, and custom designs for the
4o Resonance Hours. His picks: each episode's own emblem on his cover · drawn from that night's real sky ·
the drawer matches the Player's rail.

## What was touched

| File | What changed |
| --- | --- |
| `styles.css` | New last section `EPISODE EMBLEMS`. In the phone block of the `FRONTEND PASS` section, the stage height now follows a `--cap` variable (14 px, 34 px when an episode is showing) so the moon line fits under the cover. |
| `visuals/night-transmission.css` | New last section `EPISODE EMBLEMS` (the seal on the disc). |
| `nav-drawer.css` | New last section `DRAWER IN THE RAIL'S LANGUAGE`. |
| `docs/episode-emblems.cjs` | New. The generator for the emblem rules. Not deployed (it is not in the `pages.yml` file list). |

Not touched: every HTML page, every JS file (`nav-drawer.js` included), `data/library.json`, `pages.yml`,
everything under `assets/`. No new asset folders: the emblems are inline SVG inside the CSS, so the deploy
file list did not need to change.

## Episode emblems

Each episode keeps the shared cover and adds a small round seal:

- the Moon as it stood at 9:00 PM Central on the episode's date (how much is lit, and which side)
- a ring around it that runs as far round as the episode runs on a 90-minute dial, starting at 12 o'clock
- Dec 21 carries a small star at 6 o'clock: the winter solstice

| Ep. | Date | Moon at 9 PM Central | Lit | Runtime on the 90-minute dial |
| --- | --- | --- | --- | --- |
| 01 | Nov 25 | waning gibbous | 96.7% | 46:37 → 52% |
| 02 | Nov 27 | waning gibbous | 83.0% | 19:03 → 21% |
| 03 | Dec 9 | new moon | 1.1% | 21:13 → 24% |
| 04 | Dec 12 | waxing crescent | 14.2% | 42:16 → 47% |
| 05 | Dec 17 | waxing gibbous | 59.1% | 44:46 → 50% |
| 06 | Dec 21 | waxing gibbous, winter solstice | 94.4% | 1:14:10 → 82% |

The Moon comes from a short almanac series inside the generator (Sun–Moon elongation → lit fraction). Checked
against four known moments of 2026: full Nov 24 (179.8°), new Dec 9 (0.0°), first quarter Dec 17 (90.0°),
full Dec 24 (179.9°).

Where a seal shows:

| Place | Rule | Hook already in the page |
| --- | --- | --- |
| On the Player's cover, left edge | `.cover-frame::after` | `#stage-cover[data-track="<id>"]` |
| On the episode's row in the list (moon only) | `.track-thumb::after` | `.track-select[data-track-id="<id>"]` |
| A line under the cover caption ("Moon that night · …") | `.release-caption::after` | same as the cover |
| On Night Transmission's disc (it turns with the disc) | `.compact-disc::after` | `#track-select option[value="<id>"]:checked` |

All four are keyed with `:has()` on ids the pages already write. A track with no rule (the four songs, or a new
episode before its rule exists) shows no seal and no moon line; nothing else on the page changes. On phones a
new episode without a rule leaves 20 px of empty room under the caption until its rule is added.

### Adding an episode's emblem

1. In `docs/episode-emblems.cjs`, add one line to `EPISODES`: the track id, the date, and the runtime as the
   list shows it. A fourth value is optional and adds the star plus its words to the moon line.
2. Run `node docs/episode-emblems.cjs`. It prints a `/*PLAYER*/` block and a `/*NIGHT*/` block.
3. In `styles.css`, in the `EPISODE EMBLEMS` section, replace everything after the `.release-caption::after { … }`
   rule with the `/*PLAYER*/` block.
4. In `visuals/night-transmission.css`, in the `EPISODE EMBLEMS` section, replace everything after the
   `.compact-disc::after { … }` rule with the `/*NIGHT*/` block.

The generator reads nothing from the repo. It only uses the ids, dates and runtimes typed into its list.

## The drawer

CSS only. `nav-drawer.js` and the markup it builds are unchanged; the section restyles the classes it already
writes (`.rg-drawer`, `-head`, `-badge`, `-close`, `-section`, `-list`, `-link`, `-num`, `-copy`, `-tag`,
`-arrow`, `-foot`, `-ext`, `-note`, and `.rg-menu-btn`).

- Rooms are rows divided by hairlines with square corners, the way episodes are in the rail.
- The diamond RG mark from the masthead, the same condensed titles and mono labels as the rail.
- The room you are in is marked the way the current episode is: a tinted row with a gold edge.
- Room descriptions wrap onto a second line. Before, the longer ones ended in "…" after the type lift.
- The foot links are underlined mono links with their arrows, like the rail's own foot.
- The Menu and Share buttons are square hairline buttons, like the stage buttons beside them.
- Fonts and colors are written out inside `.rg-drawer`, so it looks the same in all five rooms whatever
  that room's palette is.

## Measured after (5 rooms × 7 sizes: 375, 384, 393, 430, 800, 1366, 1920)

| Measure | Result |
| --- | --- |
| Text under 12 px | 0 |
| Touch targets under 44 px | 0 |
| Text cut off with "…" | 0 |
| Wider than the screen | 0 |
| Page errors | 0 |

The drawer opened in all five rooms at 375, 393 and 800: no text cut off, no text under 12 px, no small
targets, no scrolling needed, 0 errors. Still working after the change: picking an episode, the visual picker,
Liquid Chrome, the pace and intensity buttons.

Checked on stand-ins only (`C:\tools\rg-player-preview\preview-server.cjs` answers every cover, audio file and
cue file with a made-up placeholder), so no podcast or music content was opened.

## Backups and undo

| Backup | Restores |
| --- | --- |
| `backups/styles.css.2026-12-22-fable-emblems.bak` | `styles.css` as it was after the frontend pass |
| `backups/nav-drawer.css.2026-12-22-fable-drawer.bak` | `nav-drawer.css` as it was after the frontend pass |
| `visuals/backups/night-transmission.css.2026-12-22-fable-emblems.bak` | `visuals/night-transmission.css` as it was after the frontend pass |

To drop only the emblems: delete the two `EPISODE EMBLEMS` sections. To drop only the drawer look: delete the
`DRAWER IN THE RAIL'S LANGUAGE` section. Each is the last section of its file.

## For Gemini

- The stylesheet links still carry `?v=20261222-3`. No HTML was edited, so the stamp was not bumped. GitHub Pages
  caches for 10 minutes; bump the stamp if a longer-lived cache ever sits in front.
- If `nav-drawer.js` changes the class names it writes, the drawer section needs the same names.
- If the track id pattern changes (`resonance-hour-YYYY-MM-DD`), re-run the generator with the new ids. The
  34 px `--cap` rule in the phone block keys on ids that start with `resonance-hour-`.
- `AGENTS.md`, `CLAUDE-DO-NOT-TOUCH-SONGS.md` and `CLAUDE.md` have changes in the working folder that are not
  mine; I left them out of every commit.
