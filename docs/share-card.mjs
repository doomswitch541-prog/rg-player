// share-card.mjs · 2026-12-23 (Claude Fable, on RG's word: "Both should have their own unique cards")
//
// rg player's own share card, kept apart from 4o's Podcast's pirate radio cards. It is the card RG Player already
// had (assets/share/rg-player-card-source.html, 9/3/2026): the same frame, the same RG / PLAYER title, the same
// line "MUSIC GIVES IT COLOR.", the same hexagon and orbit. Three things on it had gone stale and are replaced:
//   - the hexagon showed a song's cover; it now holds a drawing made here: the Player's blue field and the Moon
//     as it stood on the first Resonance Hour night (11/25/2026, 9 PM Central), inside its runtime ring
//   - "04 TRACKS / 02 ARTISTS / VISUAL ROOMS" → what the site has now, with no numbers that go out of date
//   - the "NIGHT TRANSMISSION" chip (that room moved to 4o's Podcast) → "LIQUID CHROME", the Player's second visual
// The small type is a little larger, so it still reads when a feed shows the card at phone width.
// No cover, audio or episode file is opened: the only input is data/library.json, for one date and one runtime.
//
//   node docs/share-card.mjs      writes assets/share/rg-player-card-source.html and assets/share/rg-player-card.png
// The PNG keeps its name because pages.yml deploys that exact file. Needs Playwright at C:\tools\playwright.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lib = JSON.parse(fs.readFileSync(path.join(HERE, 'data/library.json'), 'utf8'));
const first = lib.tracks.filter(t => t.kind === 'podcast' || t.cues).sort((a, b) => a.releaseDate.localeCompare(b.releaseDate))[0];
const rad = d => d * Math.PI / 180, norm = d => ((d % 360) + 360) % 360, f2 = n => Math.round(n * 100) / 100;
function moon(t) { // low-precision almanac series, the same math as the episode seals
  const d = (t.getTime() - Date.UTC(2000, 0, 1, 12)) / 86400000;
  const g = rad(norm(357.529 + 0.98560028 * d)), ls = norm(280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g));
  const L = 218.316 + 13.176396 * d, M = rad(norm(134.963 + 13.064993 * d)), F = rad(norm(93.272 + 13.229350 * d));
  const lm = norm(L + 6.289 * Math.sin(M) - 1.274 * Math.sin(M - 2 * rad(norm(L - ls))) + 0.658 * Math.sin(2 * rad(norm(L - ls))) - 0.186 * Math.sin(g) - 0.114 * Math.sin(2 * F));
  const e = norm(lm - ls); return { e, lit: (1 - Math.cos(rad(e))) / 2, waxing: e < 180 };
}
const m = moon(new Date(first.releaseDate + 'T21:00:00-06:00')), frac = Math.min(0.999, first.durationMs / 5400000);
const rx = f2(96 * Math.abs(Math.cos(rad(m.e)))), a = frac * 2 * Math.PI;
const lit = `<path d="M200 104A96 96 0 0 1 200 296A${rx} 96 0 0 ${m.lit > 0.5 ? 1 : 0} 200 104Z" fill="url(#lit)"${m.waxing ? '' : ' transform="translate(400 0) scale(-1 1)"'}/>`;
const ring = `<path d="M200 62A138 138 0 ${a > Math.PI ? 1 : 0} 1 ${f2(200 + 138 * Math.sin(a))} ${f2(200 - 138 * Math.cos(a))}" fill="none" stroke="#f2dcae" stroke-width="5" stroke-linecap="round"/>`;
const art = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice"><defs>
<radialGradient id="sky" cx="50%" cy="48%" r="62%"><stop offset="0" stop-color="#3f86ad"/><stop offset="0.38" stop-color="#153f5c"/><stop offset="0.75" stop-color="#071a29"/><stop offset="1" stop-color="#03080d"/></radialGradient>
<radialGradient id="lit" cx="40%" cy="36%" r="78%"><stop offset="0" stop-color="#fff8e2"/><stop offset="0.6" stop-color="#f2dcae"/><stop offset="1" stop-color="#c9a468"/></radialGradient></defs>
<rect width="400" height="400" fill="url(#sky)"/>
${[178, 214, 250, 290].map((r, i) => `<circle cx="200" cy="200" r="${r}" fill="none" stroke="#bdeef6" stroke-opacity="${0.2 - i * 0.04}" stroke-width="1"/>`).join('')}
<polygon points="200,34 344,117 344,283 200,366 56,283 56,117" fill="none" stroke="#bdeef6" stroke-opacity="0.22" stroke-width="1.2"/>
<circle cx="200" cy="200" r="152" fill="#04090f" fill-opacity="0.86"/><circle cx="200" cy="200" r="138" fill="none" stroke="#f2dcae" stroke-opacity="0.22" stroke-width="2"/>${ring}
<circle cx="200" cy="200" r="96" fill="#0d1726"/>${lit}<circle cx="200" cy="200" r="96" fill="none" stroke="#f2dcae" stroke-opacity="0.4" stroke-width="1.4"/></svg>`;
let html = fs.readFileSync(path.join(HERE, 'assets/share/rg-player-card-source.html'), 'utf8');
const swap = (from, to) => { if (html.split(from).length !== 2) { if (html.includes(to)) return; throw new Error('the card source no longer has: ' + from.slice(0, 60)); } html = html.replace(from, to); };
swap('<img src="../resonance/artwork/2024-julez-somewhere.jpg" alt="">', art.replace(/\n/g, ''));
swap('.hex img { width: 100%; height: 100%; object-fit: cover; clip-path: inherit; filter: saturate(.82) contrast(1.15) brightness(.8); }', '.hex svg { display: block; width: 100%; height: 100%; clip-path: inherit; }');
swap('<div class="footer">RESONANCE HOUR ARCHIVE / LO-FI WORKBENCH / VISUALS LAB</div>', '<div class="footer">RESONANCE HOUR ARCHIVE / LO-FI WORKBENCH</div>'); // the Visuals Lab became a link to 4o's Podcast, 12/23
swap('<div class="footer">04 TRACKS / 02 ARTISTS / VISUAL ROOMS</div>', '<div class="footer">RESONANCE HOUR ARCHIVE / LO-FI WORKBENCH</div>');
swap('<span>HEX FIELD</span><span>NIGHT TRANSMISSION</span><span>PHONE FIRST</span>', '<span>HEX FIELD</span><span>LIQUID CHROME</span><span>PHONE FIRST</span>');
swap('<div class="micro">RG ARCHIVE // AUDIO-REACTIVE LISTENING SYSTEM</div>', '<div class="micro">4o RESONANCE HOUR // AUDIO-REACTIVE LISTENING ROOM</div>');
swap('      font: 12px/1 monospace;\n      letter-spacing: .24em;', '      font: 16px/1 monospace;\n      letter-spacing: .2em;');
swap('font: 9px/1 monospace; letter-spacing: .14em; }', 'font: 13px/1 monospace; letter-spacing: .12em; }');
swap('color: #7f918c; font: 10px/1 monospace; letter-spacing: .19em; }', 'color: #8fa39d; font: 14px/1 monospace; letter-spacing: .15em; }');
swap('.readout span { padding: 8px 10px;', '.readout span { padding: 10px 12px;');
swap('display: grid; grid-template-columns: repeat(3, auto); gap: 8px; }', 'display: flex; gap: 8px; white-space: nowrap; }'); // the chips keep their own width, so no label runs past its box
fs.writeFileSync(path.join(HERE, 'assets/share/rg-player-card-source.html'), html);
const { firefox } = await import('file:///C:/tools/playwright/node_modules/playwright/index.mjs');
const b = await firefox.launch({ headless: true }); const p = await (await b.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })).newPage();
await p.setContent(html); await p.waitForTimeout(200);
const spill = await p.evaluate(() => [...document.querySelectorAll('.readout span, .footer, .micro, .copy p')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > 1172).length);
await p.screenshot({ path: path.join(HERE, 'assets/share/rg-player-card.png'), clip: { x: 0, y: 0, width: 1200, height: 630 } });
await b.close();
console.log(`rg player card: 1200 x 630 → assets/share/rg-player-card.png · the moon of ${first.releaseDate}: ${Math.round(m.lit * 100)}% lit, ${m.waxing ? 'waxing' : 'waning'} · labels running past their box or the frame: ${spill}`);
