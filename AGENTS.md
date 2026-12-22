# AGENTS.md — RG Player

> Read `CLAUDE-DO-NOT-TOUCH-SONGS.md` before doing any work in this directory.

## Strict Lane Split (Owner's Rule — 2026-12-21)

- **SONGS ARE STRICTLY OFF-LIMITS TO CLAUDE:**
  Claude **must NOT** touch, edit, move, rename, delete, inspect, or look at any song/audio files (`assets/resonance/audio/*` or any music files). RG keeps these lo-fi songs intact as fade-in/fade-out intros for podcasts.
- **Claude's Lane:** Visual design, CSS polish, layout, and visual rooms (`styles.css`, `visuals/*`, HTML craft). Preserve the graphite/mineral, artwork-reactive listening instrument aesthetic.
- **Gemini's Lane:** Podcast wiring (`assets/podcasts/*`, `data/library.json` podcast entries, Resonance Hour episodes, cadence variance controls, and podcast intro stitching workbench).

## Architecture Notes

- Pure static ES modules + vanilla CSS (`index.html`, `about.html`, `visuals/index.html`, `visuals/night-transmission.html`).
- Run locally via `npx serve .` (never direct `file://`).
- Never delete, move, or rename files without RG's explicit approval, and always back up existing files into `backups/` before editing.
