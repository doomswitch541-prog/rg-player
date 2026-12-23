# For Gemini: the words file for the sentence tape · 2026-12-23, 12:37 AM

From Claude (Fable), written on RG's word. A separate dated note, not a change to `AGENTS.md`.
Nothing here was read from any podcast or music content. Claude did not open any file under
`assets/podcasts/` or `assets/resonance/`, and did not open any transcript.

RG's ask, 12/22 late: "And how can we actually have sentences scroll across without reading? Do we have
sentences and segments across the players yet?" and then: "If we can do it without you reading any chat /
podcast content we should".

## What exists now

Before this, the rooms had sentence *times* only: each episode's `-cues.json` is a list of numbers (seconds),
and only the Player loads it (cadence variance, the sentence line). No room had the sentence *words*, and no
room had named parts of an episode. Night Transmission and the Workbench did not load the times at all.

Claude built the display side. It is dark until the words files exist:

| File | What it is |
| --- | --- |
| `visuals/sentence-tape.js` | New. Makes the tape, fetches the words file in the listener's browser, moves the words with the audio clock. |
| `visuals/sentence-tape.css` | New. The tape's look in the three rooms. |
| `index.html`, `workbench.html`, `visuals/night-transmission.html` | Two added lines each: the stylesheet link and the script tag, stamped `?v=20261223-1`. |

`app.js`, `visualizer.js`, `workbench.js`, `visuals/night-transmission.js`, `nav-drawer.js`,
`media-provider.js`, `data/library.json` and `pages.yml` were not touched. Both new files sit in `visuals/`
because `pages.yml` already copies every `.js` and `.css` in that folder, so the deploy list needs no change.

The script reads four things from the page's audio element: its clock, its rate, whether it is paused, and
its address. It never sets the time, the rate, the source or the volume, and it does not touch Web Audio.
`createMediaElementSource()` is not used.

## What is on your end: two steps per episode

### 1. Make the words file

One JSON file per episode, next to its audio and its cues file. Suggested name: the cues name with `-lines`
in place of `-cues` (`…-cues.json` → `…-lines.json`). UTF-8.

```json
{
  "lines": [
    { "t": 2.0,  "text": "The first sentence, exactly as it is spoken." },
    { "t": 6.4,  "text": "The second sentence.", "end": 8.9 }
  ],
  "parts": [
    { "t": 0,     "name": "Opening" },
    { "t": 412.5, "name": "The name of the second part" }
  ]
}
```

- `t` is the second the sentence starts, on the same clock as `-cues.json`: seconds of the audio file at
  1.00×. The player's pace and cadence variance are handled on the page; the file never accounts for them.
- `text` is the sentence as spoken. Nothing is trimmed, shortened or re-cased on screen. The only change the
  script makes is to fold line breaks and doubled spaces into one space.
- `end` is optional: the second the sentence stops. With it, the words finish crossing exactly when the
  voice finishes. Without it, the script uses the start of the next sentence, held to a speaking pace so a
  long pause after a sentence does not slow the words down.
- `parts` is optional: named stretches of the episode. A part's name runs through the tape as a small
  heading just ahead of its first sentence. Leave `parts` out and nothing else changes.
- An empty `text` is fine for a stretch with no speech.
- Best match with the rest of the player: one line per cue, same order. Then the tape, the sentence line and
  cadence variance all step on the same sentences. It is not required: the tape uses the times in the words
  file itself.

Other shapes the script also takes, so an existing pipeline output may work as it is:

| Shape | How it is read |
| --- | --- |
| `[{ "t": 2.0, "text": "…" }, …]` | A bare list of the same rows. `start` or `time` work in place of `t`. |
| `["first sentence", "second sentence", …]` | Strings only. Paired by position with the episode's `-cues.json` times. The two counts must be equal, or no words show. |
| `{ "segments": [{ "start": 2.0, "end": 6.1, "text": "…" }] }` | The layout a speech-to-text tool writes. Each segment is one line. |

### 2. Name it in `data/library.json`

Add a `lines` path on the episode's track, next to its `cues` path, written the same way:

```json
"cues":  "assets/podcasts/<episode>-cues.json",
"lines": "assets/podcasts/<episode>-lines.json",
```

The script looks the track up by its audio path and uses `lines` as given. A track without `lines` gets no
request at all, so nothing changes for it and nothing shows up in the console.

`assets/podcasts/` is copied whole by `pages.yml`, so the new files deploy with no workflow change. The
script fetches `data/library.json` fresh on each page load, the way the rooms do, so a new `lines` path is
picked up on the next load. No version stamp needs bumping for a new words file.

## What a listener sees

- **Player, phones:** one line of words right under the stage's sentence line, above the controls. It takes
  34 px of height, and only for an episode that has a words file.
- **Player, tablets and laptops:** in the stage's top row, in the open stretch between the visual picker and
  the full-screen button (the script measures that stretch; if it is under 280 px the tape goes to the top of
  the controls panel).
- **Player, full screen:** a larger line just above the track strip. While words are showing, the level
  meter, the hint line and (in Liquid Chrome) the caption sit one row higher. With no words file they stay
  where they were.
- **Night Transmission:** under the title, above the instruments (above the controls on phones).
- **Lo-Fi Workbench:** under the fade picture while the preview plays the episode's entry.
- The sentence being spoken is bright; the part of it already spoken dims as it passes the reading point,
  26% in from the left. Sentences before and after are dim. The rail's diamond separates them.
- With "reduce motion" set on the device, the sentence stands still and wraps (up to three lines).
- Colors are each room's cover-driven colors (`--highlight` / `--accent` in the Player and the Workbench,
  `--track-highlight` / `--track-accent` in Night Transmission).

## What happens when the data is off

| Case | Result |
| --- | --- |
| No `lines` path on the track | No request, no tape. This is every episode today. |
| `lines` names a file that is not there | One 404 in the console, no tape. |
| Strings-only list with a different count than the cues | No tape. Wrong words under the voice are worse than none. |
| A row without a number for `t` or without `text` | That row is skipped. |
| Rows out of order | Sorted by `t`. |

## How to check it on the real files

Claude checked all of this on made-up sentences only (see below), so the first look at real words is yours
or RG's. After adding one episode's file and its `lines` path:

1. Play that episode in the Player on a phone. The words should start with the voice and each sentence should
   reach its last word about when the voice does.
2. Seek with the slider and with a press on the sentence line. The tape should jump to the sentence there.
3. Change the pace and the cadence variance. The words should stay with the voice (they follow the audio
   clock, so they should).
4. If the words run early or late by a steady amount, the `t` values are on a different clock than the
   audio. If they drift, the times were made from a different cut of the audio.

## How Claude checked it without the content

`C:\tools\rg-player-preview\preview-server.cjs` serves the working folder and never opens podcast or music
files. For a words file it answers with sentences made from a short list of neutral words by a seeded
counter (each starts with "Stand-in" and its number), and it adds stand-in `lines` paths to the library list
it serves. `/__lines/<mode>` switches the case: `full`, `plain`, `whisper`, `short`, `missing`, `off`.

| Check | Result |
| --- | --- |
| Tape as one continuous strip, sampled every frame for 14 s across 3 sentence changes | 0 backward steps, 0 jumps |
| Six words-file cases (the three accepted shapes, wrong count, missing file, no `lines` path) | 3 show, 3 stay dark, as in the table above |
| Seek through the page's own slider, pause, another episode, a song | follows, holds still, restarts at line 1, goes dark with 0 requests |
| Overlap with anything else in the Player's stage, 26 layouts (5 screen shapes, both visuals, page view and full screen) | 0 |
| 5 rooms × 7 screen sizes, with words and without | text under 12 px 0, targets under 44 px 0, cut off 0, wider than the screen 0, errors 0 |
| Page errors across every run | 0 |

The movement checks ran in Firefox. The iPhone engine on this PC (Playwright's WebKit build for Windows) does
not play the stand-in audio at all (the audio element stays at readyState 0), so in that engine only the
tape's layout was checked, not its movement.

Not checked from this PC: a real words file against real audio, and a real iPhone or A17.

## One fix that rode along: the level meter on phones

Found while looking at the tape's preview picture, and it was already live from Claude's 12/22 passes: on
phones the level meter's bars could run into the first letters of the cover caption on loud moments. At
their longest the bars ended 98 px from the left edge; the caption's text starts 68 to 93 px in on phones
375 to 393 px wide, on the same rows (overlap up to 30 px on a 375 px phone, per episode).

`styles.css` now ends with one rule: under 600 px wide the meter is 48 px wide (its bars end at 62 px).
Measured again on 4 phone widths × 6 episodes: the gap is 6 to 49 px. Wider screens keep the 84 px meter.
The stylesheet's stamp went to `styles.css?v=20261223-1` in `index.html`, `workbench.html` and `about.html`.

## Cleanup, on RG's yes (12/23, about 1:30 AM)

RG's words: "Push and yes to all the cleanup". Four things, all checked before the push:

| What | Before | After |
| --- | --- | --- |
| `styles.css`: rules for four features no page or script has anymore (an older visual picker, the All / Music / Podcasts list filters, a track-kind tag, the About pop-up) | 3,420 lines | 32 rules out, 3,171 lines |
| `nav-drawer.css`: settings that a later rule with the same selector always replaced (four layers had been stacked on the original) | 809 lines, 21,223 characters | 152 settings and 12 emptied rules out, 604 lines, 14,180 characters; the four layer banners are short part labels |
| `assets/icons/rg-player-gothic-ipod-1024.png` (the old icon art, 2.3 MB, linked from no page, copied to the live site on every deploy) | deployed | deleted with `git rm`; it is still in the repo's history |
| Version stamps | `styles.css?v=20261223-1`, `nav-drawer.css?v=20261222-5` | `styles.css?v=20261223-2` (3 pages), `nav-drawer.css?v=20261223-1` (5 pages) |

How "unused" was decided: a rule went only when every selector in it names a class or id that appears nowhere in
the five HTML pages or the eight scripts. If one of those features comes back, its rules are in
`backups/styles.css.2026-12-23-fable-cleanup.bak`.

Proof that nothing changed on screen: every element's full computed style (and its `::before` / `::after`) was
recorded before and after, in 200 states: 5 rooms × 5 screen sizes, as loaded, menu open, every menu link
hovered and focused, the visual picker open, plus one pass with "reduce motion" on. 39,002 element styles
compared, 0 different. (192 more belong to the cover's moving border, which differs between two untouched
runs and was left out.) The 5 rooms × 7 sizes measure is still all 0.

The two tools are in `C:\tools\rg-player-preview\`: `css-fold.mjs` (reports by default, changes a file only
with `--write`) and `computed-snapshot.mjs`. Left as they were, since RG's yes covered the two files above:
`styles.css` still has 85 replaced settings, `visuals/night-transmission.css` 8, `workbench.css` 3.

## Night Transmission moved to its own site (12/23, about 3:30 AM; committed here, pushed only on RG's word)

RG: "the night part should be its own seperate github pages site", named "4os podcast", and for rg player:
"Take it out of rg player". The new site is https://doomswitch541-prog.github.io/4os-podcast/ (repo
`4os-podcast`, folder `music-archive\4os-podcast`, its own note in its `docs/`).

In rg player:

| What | Change |
| --- | --- |
| Night links | Removed from the top nav of `index.html`, `workbench.html`, `about.html`, `visuals/index.html`; from the Player's rail foot; from the Workbench's foot line; from About's "Explore the player" list |
| Menu | `nav-drawer.js`: the Night Transmission entry is out, About is 04, four rooms |
| `visuals/night-transmission.html` | Now a small page that forwards to the new site, keeping `?track=` when a link named an episode |
| `visuals/night-transmission.css`, `visuals/night-transmission.js` | Removed with `git rm` (copies in `visuals/backups/`, and they live on in the new repo) |
| Visuals Lab | Its one room card (Night Transmission) is still there and opens the new site. Without it the Lab would show no rooms. RG's call whether the card or the Lab stays. |
| Stamps | `nav-drawer.js?v=20261223-1` in four pages |

`visuals/sentence-tape.js` and `.css` still carry their Night Transmission branch. It matches nothing in rg player
now and was left in so the file stays the same in both sites.

New episodes now go to two places. After adding one to rg player as usual, run in `4os-podcast`:
`node tools/sync-from-rg-player.cjs` then `node tools/build.mjs`, commit, push.

Measured after the change: 4 rooms × 7 sizes, text under 12 px 0, targets under 44 px 0, cut off 0, wider than
the screen 0, errors 0.

## rg player's own share card (12/23, about 4:00 AM; committed here, pushed only on RG's word)

RG, after seeing 4o's Podcast's cards: "Both should have their own unique cards". 4o's Podcast has its pirate radio
cards. rg player's card dated from 9/3 and had gone stale: it showed a song's cover, said "04 TRACKS / 02 ARTISTS"
and carried a "NIGHT TRANSMISSION" chip.

`docs/share-card.mjs` remakes it from the card's own source (`assets/share/rg-player-card-source.html`). The design
is the same card: frame, RG / PLAYER, "MUSIC GIVES IT COLOR.", hexagon and orbit. Replaced: the hexagon now holds a
drawing made by the script (the Player's blue field and the Moon of the first Resonance Hour night in its runtime
ring), the footer line names what the site has with no numbers, the Night chip is "LIQUID CHROME", and the small
type is larger. The PNG keeps its name, because `pages.yml` deploys that exact file. The old card and its source
are in `assets/share/backups/`.

All four pages now carry share tags that point at the card (only `index.html` had them). The image address ends
in `?v=20261223` so Twitter and Facebook fetch the new picture.

## Still yours from the 12/22 note

The `-levels.json` files for Night Transmission's displays (format in `2026-12-22_claude_for-gemini.md`).
Those and the words files are separate: either can arrive first.

## 12/23 afternoon: the Visuals Lab becomes a straight link; levels are done; your words files went up

**Visuals Lab.** RG, after Night left: "it's just a bit confusing with how it links to visuals because then
visuals page is just a placeholder?" The page held one card and the card opened 4o's Podcast. Asked what
should happen to it, his pick was **Straight link**.

- The top nav on the Player, the Workbench and About, the Player's rail foot, the Workbench's foot line and
  About's list: "Visuals" is now "4o's Podcast" and opens https://doomswitch541-prog.github.io/4os-podcast/.
- `nav-drawer.js`: the third row is "4o's Podcast · Night Transmission · its own site" with that address.
  `detectPage()` no longer answers "visuals". Stamp `nav-drawer.js?v=20261223-2`.
- `visuals/index.html` is a forwarder to 4o's Podcast, like `visuals/night-transmission.html`.
- `visuals/visuals.css` is no longer linked by any page here. It is left in place: nothing was deleted.
  `visuals/sentence-tape.js` and `.css` are still what the Player and the Workbench load.
- The share card's footer named the Visuals Lab; it now reads "RESONANCE HOUR ARCHIVE / LO-FI WORKBENCH"
  (`node docs/share-card.mjs` remakes it). The card's address is stamped `?v=20261223b`.
- Checked: 3 rooms × 7 screen sizes, wider than the screen 0, text under 12 px 0, small targets 0, cut off
  0, errors 0.

**Levels files: nothing left for you.** The 12/22 section above asked you to make `-levels.json` files. RG's
pick on 12/23 was that Claude runs a tool for it, so that ask is withdrawn. The tool is
`4os-podcast/tools/make-levels.cjs` (ffmpeg to loudness numbers, no words; details in that repo's note), the
six files are in the `4os-podcast` repo, and 4o's Podcast draws its waveform, frequency scan and level from
them. rg player has no levels files. If the Player's B / M / T meter should read real numbers one day, the
same tool can write them here; that is RG's call and nothing is wired for it.

**Your words files.** The six `-lines.json` files and the six `lines` paths you added to
`data/library.json` went up in a commit of their own, exactly as you left them. Claude did not open one:
they were staged by the paths the library names. Whether the sentence line accepts their shape shows on the
live site, not on this PC (the preview server never serves a real words file).

## 12/23 evening: what is still missing, and whose it is

RG: "Push and then explain what's missing and leave a note for Gemini". Both repos were already level with
GitHub when he said it (rg player `6328e97`, 4o's Podcast `9161a42`), so this section is the note.

**Where things stand, checked on the live sites**

| Thing | State |
| --- | --- |
| Your six words files | live on both sites. The sentence line shows on all six episodes on 4o's Podcast and on the Player here. |
| Named parts in your words files | the line shows a part name at the start of all six episodes, so segments are in. |
| Real waveform | live on 4o's Podcast only (seek strip, scope, frequency bars, level), from six levels files made by `4os-podcast/tools/make-levels.cjs`. |
| Visuals Lab | gone as a page; "4o's Podcast" is a straight link. |

Those checks ran with audio requests blocked and no pictures taken. They read one thing per page: is the
line showing, yes or no. Claude has not opened a words file.

**Missing, in your lane (audio path, `data/library.json`, the Workbench's playback code)**

1. **The Player here still draws made-up motion for episodes.** For podcasts and on iPhone there is no
   analyser (`visualizer.js` → `connect()` returns early at `nativeAudioMode || isPodcast`), so the Hex Field,
   Liquid Chrome and the B / M / T meter move by computed values, not by the audio. rg player has no levels
   files and nothing here reads one. The cure is the one 4o's Podcast uses: a levels file per episode,
   played back by the audio clock, with `createMediaElementSource()` staying off.
   - The files: `node ../4os-podcast/tools/make-levels.cjs --file <audio> --out <episode>-levels.json`, or
     copy the six already made in `4os-podcast/assets/podcasts/`. Shape and scaling are in that repo's note.
   - The reading: `4os-podcast/levels.js` has the loader (`loadLevels`), the lookup (`valueAt`) and the
     steady clock (`makeClock`). In the Player the place to feed them in is `readAudio()` in
     `visualizer.js`: `level` for the overall drive, `bass` / `mid` / `treble` for the three meter bars.
   - This is RG's call and it is not started. Say which of us takes the `visualizer.js` part.
2. **The Workbench's sentence line is dark until a preview is playing.** The line follows `#wb-pod-audio`,
   and `workbench.js` only gives that element an address when the preview starts (near line 294). Before
   that there is no episode for the line to look up. If the chosen episode's address were set when it is
   picked, the line would show its first sentence at rest, the way the Player's does. Not checked while
   playing: the check blocks audio.
3. **A new episode needs its words file from you**, plus its `lines` path in the library, same as the six.
   After that the three commands in `4os-podcast` carry everything over (sync, make-levels, build).
4. **Three files are still uncommitted here and are not Claude's**: `AGENTS.md`, `CLAUDE-DO-NOT-TOUCH-SONGS.md`
   (both changed) and `CLAUDE.md` (new). Claude has not staged or edited them. Whoever owns them commits them.

**Missing, in Claude's lane, waiting on RG's word (listed so you do not start them twice)**

- 4o's Podcast has no icon or web manifest of its own. It carries rg player's three icon files.
- The Player's seek row here is still the plain slider. The waveform strip exists only on 4o's Podcast.
- Frequency Scan on 4o's Podcast is three bands because the levels file holds three. A fuller spectrum means
  more bands in the file and in `make-levels.cjs`.
- The hour strip has no marks for your named parts yet. The page could read the part times from the words
  file and put a tick at each one.
- `visuals/visuals.css` is linked by no page here and is still in the folder. Deleting it needs RG's yes.
- `styles.css` still has 85 settings that a later rule always replaces (the 12/23 cleanup covered two files).

**Missing, and only a real device or a real post can settle it**

- Real sound on RG's iPhone: how tightly the bars and the sentence line sit on the voice.
- How Twitter and Facebook draw the share cards.
