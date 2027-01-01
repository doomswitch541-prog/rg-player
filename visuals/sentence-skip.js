// RG Player · the skip row · 2027-01-01 (Claude Fable, on RG's word)
//
// Four big buttons under the play row: back a turn, back a sentence, forward a sentence, forward a turn, and a line
// above them that says where the voice is, in the podcast app's words: TURN 07 / 33 · SENTENCE 3 / 22.
// A sentence is one line the voice reads (a row of the sentence list). A turn is a named part of the episode.
// The small marks on the stage show the same sentences; these are the same jumps at a size a thumb can hit.
//
// What it reads: the words file the sentence list reads (the "lines" path on the episode's track in
// data/library.json) for its times and part names, and the audio element's clock and address.
// What it touches on the page, and nothing else: #seek, the page's own slider. To jump, it sets the slider's value and
// sends the slider's own "input" and "change" events, so app.js moves the audio exactly as it does for a finger on the
// slider. The slider steps in thousandths of the episode, which is seconds apart on a long one, so for the moment of
// the jump its step is opened up and then put back. It never sets anything on the audio element.
// An episode with no words file, or a song, gets no row. Keys, one press each: [ ] a sentence · - = a turn.

const audio = document.getElementById("audio");
const seek = document.getElementById("seek");
const transport = document.querySelector(".transport");
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };

if (audio && seek && transport) start();

function start() {
  // ── the times and part names, found the way the sentence list finds its words ──
  const site = new URL("..", import.meta.url); // this file sits in visuals/: one step up is the site's root
  let catalog = null;
  const library = () => (catalog ||= fetch(new URL("data/library.json", site), { cache: "no-store", headers: { Accept: "application/json" } })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => (Array.isArray(data?.tracks) ? data.tracks : []))
    .catch(() => []));
  async function addresses() {
    const tracks = await library();
    const source = audio.currentSrc || audio.src || "";
    if (!source) return null;
    let path;
    try { path = decodeURIComponent(new URL(source, document.baseURI).pathname); } catch { return null; }
    const track = tracks.find((entry) => {
      const file = entry?.audio?.delivery?.path || entry?.audio?.publicPath || entry?.audio?.visualizerPath;
      return typeof entry?.lines === "string" && entry.lines && typeof file === "string" && path.endsWith(`/${file.replace(/^\.?\/+/, "")}`);
    });
    if (!track) return null;
    return { lines: new URL(track.lines, site).href, cues: typeof track.cues === "string" && track.cues ? new URL(track.cues, site).href : null };
  }
  const seconds = (row) => { const value = Number(row?.t ?? row?.start ?? row?.time); return Number.isFinite(value) && value >= 0 ? value : null; };
  const tidy = (text) => String(text).replace(/\s+/g, " ").trim();
  // only the times and the part names are kept: the words themselves are the sentence list's business
  function read(raw, cueTimes) {
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.lines) ? raw.lines : Array.isArray(raw?.segments) ? raw.segments : null;
    if (!list || !list.length) return null;
    let times = [];
    if (typeof list[0] === "string") { if (!cueTimes || cueTimes.length !== list.length) return null; times = cueTimes.slice(); }
    else for (const row of list) { const t = seconds(row); if (t !== null && typeof row?.text === "string") times.push(t); }
    if (!times.length) return null;
    times.sort((a, b) => a - b);
    const starts = []; // { first: index of the part's first sentence, name }
    for (const part of Array.isArray(raw?.parts) ? raw.parts : []) {
      const t = seconds(part);
      const name = typeof part?.name === "string" ? part.name : typeof part?.title === "string" ? part.title : null;
      if (t === null || !name || !tidy(name)) continue;
      let first = times.findIndex((time) => time >= t - 0.25);
      if (first < 0) first = times.length - 1;
      if (!starts.some((s) => s.first === first)) starts.push({ first, name: tidy(name) });
    }
    starts.sort((a, b) => a.first - b.first);
    return { times, parts: starts };
  }
  const cache = new Map();
  let words = null, wordsFor = null;
  async function load() {
    const address = await addresses();
    const next = address ? address.lines : null;
    if (next === wordsFor) return;
    wordsFor = next;
    let held = next ? cache.get(next) : null;
    if (next && held === undefined) {
      held = null;
      try {
        const response = await fetch(next, { headers: { Accept: "application/json" } });
        if (response.ok) {
          const raw = await response.json();
          let cueTimes = null;
          const list = Array.isArray(raw) ? raw : raw?.lines;
          if (Array.isArray(list) && typeof list[0] === "string" && address.cues) {
            const cues = await fetch(address.cues, { headers: { Accept: "application/json" } });
            if (cues.ok) { const numbers = await cues.json(); if (Array.isArray(numbers)) cueTimes = numbers.filter((n) => typeof n === "number" && Number.isFinite(n)); }
          }
          held = read(raw, cueTimes);
        }
      } catch { held = null; }
      cache.set(next, held);
    }
    if (next !== wordsFor) return;
    words = held || null;
    row.hidden = !words;
    row.classList.toggle("has-turns", Boolean(words && words.parts.length > 1));
    shown = "";
    paint();
  }

  // ── the row ──
  const row = el("div", "sentence-skip");
  row.hidden = true;
  row.setAttribute("role", "group"); row.setAttribute("aria-label", "Skip by sentence or by turn");
  const where = el("p", "sentence-skip-where", "");
  where.setAttribute("role", "status");
  const keys = el("div", "sentence-skip-keys");
  const button = (kind, glyph, word, label, key) => {
    const b = el("button", `sentence-skip-key sentence-skip-${kind}`);
    b.type = "button"; b.dataset.skip = kind; b.setAttribute("aria-label", label); b.title = `${label} (${key})`;
    const g = el("i", "", glyph); g.setAttribute("aria-hidden", "true");
    b.append(g, el("span", "", word));
    return b;
  };
  const turnBack = button("turn-back", "«", "Turn", "Back one turn", "-");
  const lineBack = button("line-back", "‹", "Sentence", "Back one sentence", "[");
  const lineNext = button("line-next", "›", "Sentence", "Forward one sentence", "]");
  const turnNext = button("turn-next", "»", "Turn", "Forward one turn", "=");
  keys.append(turnBack, lineBack, lineNext, turnNext);
  row.append(where, keys);
  transport.after(row);

  // ── where the voice is ──
  const now = () => (Number.isFinite(audio.currentTime) ? audio.currentTime : 0);
  function indexAt(time) {
    const times = words.times; let lo = 0, hi = times.length - 1, answer = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (times[mid] <= time + 0.05) { answer = mid; lo = mid + 1; } else hi = mid - 1; }
    return Math.max(0, answer);
  }
  function partAt(index) { let found = -1; for (let i = 0; i < words.parts.length; i += 1) { if (words.parts[i].first <= index) found = i; else break; } return found; }
  let shown = "";
  function paint() {
    if (!words) return;
    const index = indexAt(now()), total = words.times.length, p = partAt(index);
    let text;
    if (p >= 0) {
      const first = words.parts[p].first, last = (p + 1 < words.parts.length ? words.parts[p + 1].first : total) - 1;
      text = `${words.parts[p].name} · Sentence ${index - first + 1} / ${last - first + 1}`;
    } else text = `Sentence ${index + 1} / ${total}`;
    if (text !== shown) { where.textContent = text; shown = text; }
    lineNext.disabled = index >= total - 1;
    turnNext.disabled = !(p + 1 < words.parts.length);
    lineBack.disabled = index === 0 && now() - words.times[0] < 1.5;
    turnBack.disabled = lineBack.disabled;
  }

  // ── a jump, through the page's own slider ──
  function jumpTo(time) {
    const length = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    if (!length) return;
    const was = seek.getAttribute("step");
    seek.step = "any";
    seek.value = String(Math.min(1000, Math.max(0, ((time + 0.02) / length) * 1000)));
    seek.dispatchEvent(new Event("input", { bubbles: true }));
    seek.dispatchEvent(new Event("change", { bubbles: true }));
    if (was === null) seek.removeAttribute("step"); else seek.setAttribute("step", was);
    paint();
    setTimeout(paint, 150); // the audio's clock lands a moment after the slider moves
  }
  function skip(kind) {
    if (!words) return;
    const time = now(), index = indexAt(time), p = partAt(index), t = words.times;
    if (kind === "line-next") { if (index < t.length - 1) jumpTo(t[index + 1]); }
    // back: to the start of this one, or to the one before when already at its start
    else if (kind === "line-back") jumpTo(time - t[index] > 1.5 || index === 0 ? t[index] : t[index - 1]);
    else if (kind === "turn-next") { if (p + 1 < words.parts.length) jumpTo(t[words.parts[p + 1].first]); }
    else if (kind === "turn-back") {
      if (p < 0) jumpTo(t[0]);
      else { const start = t[words.parts[p].first]; jumpTo(time - start > 2.5 || p === 0 ? start : t[words.parts[p - 1].first]); }
    }
  }
  keys.addEventListener("click", (event) => { const b = event.target.closest("[data-skip]"); if (b && !b.disabled) skip(b.dataset.skip); });
  document.addEventListener("keydown", (event) => {
    if (!words || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName || "") && event.target.type !== "range") return;
    const kind = { "[": "line-back", "]": "line-next", "-": "turn-back", "=": "turn-next" }[event.key];
    if (kind) { event.preventDefault(); skip(kind); }
  });

  for (const type of ["timeupdate", "seeked", "play", "pause", "ended"]) audio.addEventListener(type, paint);
  for (const type of ["loadedmetadata", "loadstart", "emptied"]) audio.addEventListener(type, () => { load(); });
  load();
}
