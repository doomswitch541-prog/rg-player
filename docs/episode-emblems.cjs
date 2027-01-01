// rg player · each 4o Resonance Hour's emblem, from that night's real sky (Claude Fable, 2026-12-22, on RG's picks:
// "Own emblem on your cover" + "That night's real sky").
//   - the Moon as it stood at 9:00 PM Central on the episode's date: lit fraction and side, from the Sun–Moon
//     elongation (low-precision almanac series; checked against the 11/24 full, 12/9 new, 12/17 first-quarter and
//     12/24 full moons of 2026: 179.8°, 0.0°, 90.0°, 179.9°)
//   - a ring around it: the episode's runtime on a 90-minute dial, starting at 12 o'clock
//   - Dec 21 carries a small star at 6 o'clock: the winter solstice, the longest night
// Prints two CSS blocks (Player, Night Transmission) keyed by the track ids the pages already put in the DOM.
// To add an episode: add a line to EPISODES (id, date, runtime as shown in the list), run
//   node docs/episode-emblems.cjs   and paste its two blocks over the per-episode rules in styles.css and
//   visuals/night-transmission.css (steps: docs/2026-12-22_claude-emblems-and-drawer.md).
// It reads nothing from the repo: no library.json, no podcast or music content.
const EPISODES = [
  ['resonance-hour-2026-11-25', '2026-11-25', '46:37'],
  ['resonance-hour-2026-11-27', '2026-11-27', '19:03'],
  ['resonance-hour-2026-12-09', '2026-12-09', '21:13'],
  ['resonance-hour-2026-12-12', '2026-12-12', '42:16'],
  ['resonance-hour-2026-12-17', '2026-12-17', '44:46'],
  ['resonance-hour-2026-12-21', '2026-12-21', '1:14:10', 'winter solstice'],
  ['resonance-hour-2026-12-26', '2026-12-26', '1:19:35'],
];
const rad = d => d * Math.PI / 180, norm = d => ((d % 360) + 360) % 360;
function moon(t) {
  const T = (t.getTime() / 86400000 + 2440587.5 - 2451545.0) / 36525;
  const lm = 218.32 + 481267.881 * T + 6.29 * Math.sin(rad(135.0 + 477198.87 * T)) - 1.27 * Math.sin(rad(259.3 - 413335.36 * T))
    + 0.66 * Math.sin(rad(235.7 + 890534.22 * T)) + 0.21 * Math.sin(rad(269.9 + 954397.74 * T))
    - 0.19 * Math.sin(rad(357.5 + 35999.05 * T)) - 0.11 * Math.sin(rad(186.5 + 966404.03 * T));
  const g = 357.528 + 35999.050 * T, ls = 280.460 + 36000.771 * T + 1.915 * Math.sin(rad(g)) + 0.020 * Math.sin(rad(2 * g));
  const e = norm(lm - ls), lit = (1 - Math.cos(rad(e))) / 2;
  const name = lit < 0.02 ? 'new moon' : lit > 0.98 ? 'full moon' : e < 180 ? (lit < 0.5 ? 'waxing crescent' : 'waxing gibbous') : (lit > 0.5 ? 'waning gibbous' : 'waning crescent');
  return { e, lit, waxing: e < 180, name };
}
const enc = s => `url("data:image/svg+xml,${s.replace(/\s+/g, ' ').replace(/"/g, "'").replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
const f2 = n => (Math.round(n * 100) / 100).toString();

// the lit part of a disc of radius r centred on (cx, cy): the bright limb is a half circle, the terminator a half ellipse
function litPath(m, cx, cy, r) {
  const rx = f2(r * Math.abs(Math.cos(rad(m.e)))), gibbous = m.lit > 0.5;
  // drawn for a waxing moon (lit on the right, as seen from the northern hemisphere); a waning one is mirrored
  const d = `M${cx} ${cy - r}A${r} ${r} 0 0 1 ${cx} ${cy + r}A${rx} ${r} 0 0 ${gibbous ? 1 : 0} ${cx} ${cy - r}Z`;
  return `<path d="${d}" fill="url(#l)"${m.waxing ? '' : ` transform="translate(${2 * cx} 0) scale(-1 1)"`}/>`;
}
const DEFS = `<defs><linearGradient id="l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6de"/><stop offset="1" stop-color="#f4d6a0"/></linearGradient></defs>`;
function seal(m, frac, star) {
  const R = 41, a = rad(frac * 360 - 90), x = f2(50 + R * Math.cos(a)), y = f2(50 + R * Math.sin(a));
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${DEFS}
    <circle cx="50" cy="50" r="48.5" fill="#070a13" fill-opacity="0.94" stroke="#f4d6a0" stroke-opacity="0.5"/>
    <circle cx="50" cy="50" r="${R}" fill="none" stroke="#dfe6f5" stroke-opacity="0.16" stroke-width="2"/>
    <path d="M50 ${50 - R}A${R} ${R} 0 ${frac > 0.5 ? 1 : 0} 1 ${x} ${y}" fill="none" stroke="#f4d6a0" stroke-width="2.6"/>
    <path d="M50 4.5v6" stroke="#f4d6a0" stroke-width="1.6"/>
    ${star ? '<path d="M50 86.4l1.7 3.6 3.6 1.7-3.6 1.7L50 97l-1.7-3.6-3.6-1.7 3.6-1.7z" fill="#f4d6a0"/>' : ''}
    <circle cx="50" cy="50" r="27" fill="#0f1930" stroke="#8ab4f8" stroke-opacity="0.55" stroke-width="0.9"/>
    ${litPath(m, 50, 50, 27)}</svg>`);
}
function glyph(m) {
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60">${DEFS}
    <circle cx="30" cy="30" r="27" fill="#0b1226" stroke="#8ab4f8" stroke-opacity="0.7" stroke-width="1.6"/>
    ${litPath(m, 30, 30, 27)}</svg>`);
}
const mins = s => { const p = s.split(':').map(Number); return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p[0] + p[1] / 60; };

let player = '', night = '';
for (const [id, date, rt, special] of EPISODES) {
  const m = moon(new Date(date + 'T21:00:00-06:00')), frac = Math.min(1, mins(rt) / 90), pct = Math.round(m.lit * 100);
  const long = `Moon that night \\00B7  ${m.name} \\00B7  ${pct}% lit${special ? ' \\00B7  ' + special : ''}`;
  const short = `${m.name === 'new moon' ? 'new moon' : m.name + ' moon'} \\00B7  ${pct}% lit`;
  const s = seal(m, frac, !!special), g = glyph(m);
  player += `/* ${date} · ${m.name}, ${(m.lit * 100).toFixed(1)}% lit · ${rt} = ${(frac * 100).toFixed(0)}% of the dial${special ? ' · ' + special : ''} */
.cover-frame:has(#stage-cover[data-track="${id}"])::after { background-image: ${s}; }
.track-select[data-track-id="${id}"] .track-thumb::after { background-image: ${g}; }
.visual-anchor:has(#stage-cover[data-track="${id}"]) .release-caption::after { content: "${long}"; }
@media (max-width: 599px) { .visual-anchor:has(#stage-cover[data-track="${id}"]) .release-caption::after { content: "${short}"; } }
`;
  night += `/* ${date} · ${m.name}, ${(m.lit * 100).toFixed(1)}% lit */
main:has(#track-select option[value="${id}"]:checked) .compact-disc::after { background-image: ${s}; }
`;
}
console.log('/*PLAYER*/\n' + player + '/*NIGHT*/\n' + night);
