// RG Player · the docked player · 2027-01-01 (Claude Fable · design lane)
//
// The same fold-down player 4o's Podcast has, docked to the bottom of the screen: on the Player page and under the
// transcript sheet. Folded, it is a strip: play, which turn and sentence the voice is on, the clock, the speed the
// voice is playing at. Open, it adds:
//   - a scrubber with a mark where each turn starts, -15 s and +30 s at its two ends, and under it the time the voice
//     is at and the episode's length (open, the time is read there; folded, it is on the strip);
//   - four skip buttons: back a turn, back a sentence, forward a sentence, forward a turn;
//   - the cadence variance bar, which opens the pace buttons and the variance slider.
// The fold button or the P key folds and opens it. Both choices (player open, cadence open) are kept for the next visit.
//
// This page already has every engine (playback, cadence variance, the remembered place, lock-screen skip) in app.js.
// This file has none of its own: it is a second set of handles on the page's own controls, and it shows what they show.
// What it reads: data/library.json (which track the audio is, its cues and words files) and, from those two files,
// only the sentence start times and the turn names; the audio element's clock, length, speed and paused state; the
// words and pressed states of the page's own cadence variance block.
// What it presses on the page, and nothing else:
//   - #play-button;
//   - #seek: a jump sets the slider's value and sends the slider's own "input" and "change" events, so app.js moves
//     the audio exactly as it does for a finger on the slider. The slider steps in thousandths of the episode, which
//     is seconds apart on a long one, so for the moment of the jump its step is opened up and then put back;
//   - #skip-back-button and #skip-forward-button, for -15 s and +30 s;
//   - the page's pace buttons ([data-pace]) and #variance-slider (its value, then its own "input" event).
// It never sets anything on the audio element.
// What it keeps in the browser: rg-player-dock-open, rg-player-dock-cadence-open.

const html = document.documentElement;
const audio = document.getElementById("audio");
const seek = document.getElementById("seek");
const playButton = document.getElementById("play-button");
const pageBack = document.getElementById("skip-back-button");
const pageOn = document.getElementById("skip-forward-button");
const pageVariance = document.getElementById("variance-slider");
const pageSays = document.getElementById("variance-readout");
const pageBlock = document.getElementById("variance-block");
const title = document.getElementById("track-title");
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
const drawn = (className, d) => {
  const picture = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  picture.setAttribute("viewBox", "0 0 24 24"); picture.setAttribute("aria-hidden", "true"); if (className) picture.setAttribute("class", className);
  const stroke = document.createElementNS("http://www.w3.org/2000/svg", "path");
  stroke.setAttribute("d", d); picture.append(stroke);
  return picture;
};
const clockText = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m)) + ":" + String(x).padStart(2, "0"); };
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const kept = (key, fallback) => { try { const v = localStorage.getItem(key); return v === "1" ? true : v === "0" ? false : fallback; } catch { return fallback; } };
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* it still works, it is only not kept */ } };

if (audio && seek && playButton) start();

function start() {
  // ── the track that is loaded: which one it is, its sentence start times, its named turns ──
  const site = new URL("..", import.meta.url); // this file sits in visuals/: one step up is the site's root
  let catalog = null;
  const library = () => (catalog ||= fetch(new URL("data/library.json", site), { cache: "no-store", headers: { Accept: "application/json" } })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => (Array.isArray(data?.tracks) ? data.tracks : []))
    .catch(() => []));
  async function trackOf(source) {
    const tracks = await library();
    if (!source) return null;
    let path;
    try { path = decodeURIComponent(new URL(source, document.baseURI).pathname); } catch { return null; }
    return tracks.find((entry) => {
      const file = entry?.audio?.delivery?.path || entry?.audio?.publicPath || entry?.audio?.visualizerPath;
      return typeof file === "string" && path.endsWith(`/${file.replace(/^\.?\/+/, "")}`);
    }) || null;
  }
  const seconds = (row) => { const value = Number(row?.t ?? row?.start ?? row?.time); return Number.isFinite(value) && value >= 0 ? value : null; };
  const tidy = (text) => String(text).replace(/\s+/g, " ").trim();
  // only the times and the turn names are kept: the words themselves are the sentence list's and the transcript's business
  function readTimes(raw, cueTimes) {
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.lines) ? raw.lines : Array.isArray(raw?.segments) ? raw.segments : null;
    if (!list || !list.length) return null;
    let times = [];
    if (typeof list[0] === "string") { if (!cueTimes || cueTimes.length !== list.length) return null; times = cueTimes.slice(); }
    else for (const row of list) { const t = seconds(row); if (t !== null && typeof row?.text === "string") times.push(t); }
    if (!times.length) return null;
    times.sort((a, b) => a - b);
    const parts = []; // { first: index of the turn's first sentence, name }
    for (const part of Array.isArray(raw?.parts) ? raw.parts : []) {
      const t = seconds(part);
      const name = typeof part?.name === "string" ? part.name : typeof part?.title === "string" ? part.title : null;
      if (t === null || !name || !tidy(name)) continue;
      let first = times.findIndex((time) => time >= t - 0.25);
      if (first < 0) first = times.length - 1;
      if (!parts.some((p) => p.first === first)) parts.push({ first, name: tidy(name) });
    }
    parts.sort((a, b) => a.first - b.first);
    return { times, parts };
  }
  const held = new Map(); // track id → { times, parts }
  async function sentencesOf(track) {
    if (held.has(track.id)) return held.get(track.id);
    const get = async (path) => { try { const response = await fetch(new URL(path, site), { headers: { Accept: "application/json" } }); return response.ok ? await response.json() : null; } catch { return null; } };
    let data = { times: [], parts: [] }, cueTimes = null;
    if (typeof track.cues === "string" && track.cues) { const numbers = await get(track.cues); if (Array.isArray(numbers)) cueTimes = numbers.filter((n) => typeof n === "number" && Number.isFinite(n)); }
    if (typeof track.lines === "string" && track.lines) { const raw = await get(track.lines); const got = raw ? readTimes(raw, cueTimes) : null; if (got) data = got; }
    if (!data.times.length && cueTimes && cueTimes.length) data = { times: cueTimes.slice().sort((a, b) => a - b), parts: [] }; // no words file: the cue times still give the sentences
    held.set(track.id, data);
    return data;
  }
  const blank = (src) => ({ src, id: null, total: 0, times: [], parts: [] });
  let episode = blank("");
  let run = 0;
  async function load() {
    const src = audio.src || audio.currentSrc || "";
    if (src === episode.src) return;
    const mine = ++run;
    episode = blank(src);
    marksFor = "";
    dock.classList.remove("has-turns", "has-sentences");
    paint();
    const track = await trackOf(src);
    if (mine !== run || !track) return;
    episode.id = track.id;
    episode.total = (Number(track.durationMs) || 0) / 1000;
    paint();
    const data = await sentencesOf(track);
    if (mine !== run) return;
    episode.times = data.times; episode.parts = data.parts;
    dock.classList.toggle("has-sentences", data.times.length > 0);
    dock.classList.toggle("has-turns", data.parts.length > 1);
    paint();
  }

  // ── the dock ──
  const dock = el("section", "pod-player");
  dock.id = "pod-player"; dock.setAttribute("aria-label", "Player");
  const line = el("div", "pod-player-line"); line.setAttribute("aria-hidden", "true");
  const lineFill = el("i"); line.append(lineFill);
  // the strip: always there
  const strip = el("div", "pod-player-strip");
  const play = el("button", "pod-player-play");
  play.type = "button";
  play.append(drawn("pod-player-play-icon", "m8 5 11 7-11 7z"), drawn("pod-player-pause-icon", "M8 5v14M16 5v14"));
  const readout = el("div", "pod-player-readout");
  const turnAt = el("p", "pod-player-turn", ""), clock = el("p", "pod-player-clock", "");
  const sentenceAt = el("p", "pod-player-sentence", ""), rateAt = el("p", "pod-player-rate", "");
  const rowOne = el("div", "pod-player-row"), rowTwo = el("div", "pod-player-row");
  rowOne.append(turnAt, clock); rowTwo.append(sentenceAt, rateAt);
  readout.append(rowOne, rowTwo);
  const fold = el("button", "pod-player-fold");
  fold.type = "button"; fold.setAttribute("aria-controls", "pod-player-more");
  fold.append(drawn("", "m6 9 6 6 6-6"));
  strip.append(play, readout, fold);
  // the part that folds away
  const more = el("div", "pod-player-more"); more.id = "pod-player-more";
  const nudgeButton = (amount, word, label) => { const b = el("button", "pod-player-nudge", word); b.type = "button"; b.dataset.nudge = String(amount); b.setAttribute("aria-label", label); return b; };
  const back15 = nudgeButton(-15, "−15s", "Back 15 seconds"), on30 = nudgeButton(30, "+30s", "Forward 30 seconds");
  const lane = el("div", "pod-player-lane");
  const marks = el("div", "pod-player-marks"); marks.setAttribute("aria-hidden", "true");
  const scrub = el("input", "pod-player-scrub");
  scrub.type = "range"; scrub.min = "0"; scrub.max = "1000"; scrub.step = "any"; scrub.value = "0";
  scrub.setAttribute("aria-label", "Place in the episode");
  lane.append(marks, scrub);
  // the time, right under the seeker: where the voice is on the left, the episode's length on the right
  const times = el("div", "pod-player-times");
  const timeNow = el("span", "pod-player-time-now", ""), timeAll = el("span", "pod-player-time-all", "");
  times.append(timeNow, timeAll);
  const seeker = el("div", "pod-player-seeker");
  seeker.append(lane, times);
  const scrubRow = el("div", "pod-player-scrubrow");
  scrubRow.append(back15, seeker, on30);
  const keys = el("div", "pod-player-keys");
  keys.setAttribute("role", "group"); keys.setAttribute("aria-label", "Skip by sentence or by turn");
  const skipButton = (kind, glyph, word, label, key) => {
    const b = el("button", "pod-player-key");
    b.type = "button"; b.dataset.skip = kind; b.setAttribute("aria-label", label); b.title = `${label} (${key})`;
    const g = el("i", "", glyph); g.setAttribute("aria-hidden", "true");
    b.append(g, el("span", "", word));
    return b;
  };
  const turnBack = skipButton("turn-back", "«", "Turn", "Back one turn", "-");
  const lineBack = skipButton("line-back", "‹", "Sentence", "Back one sentence", "[");
  const lineNext = skipButton("line-next", "›", "Sentence", "Forward one sentence", "]");
  const turnNext = skipButton("turn-next", "»", "Turn", "Forward one turn", "=");
  keys.append(turnBack, lineBack, lineNext, turnNext);
  // cadence variance: a bar that says what the voice is doing, and under it the pace buttons and the variance slider
  const cadence = el("div", "pod-player-cadence");
  const cadenceBar = el("button", "pod-player-cadence-bar");
  cadenceBar.type = "button"; cadenceBar.setAttribute("aria-controls", "pod-player-cadence-set");
  const cadenceSays = el("strong", "pod-player-cadence-says", "");
  cadenceBar.append(el("span", "", "Cadence variance"), cadenceSays, drawn("", "m6 9 6 6 6-6"));
  const cadenceSet = el("div", "pod-player-cadence-set"); cadenceSet.id = "pod-player-cadence-set";
  const paces = el("div", "pod-player-paces");
  paces.setAttribute("role", "group"); paces.setAttribute("aria-label", "Pace");
  const pagePaces = () => [...document.querySelectorAll("#variance-block [data-pace]")]; // the page's own pace buttons
  const paceButtons = pagePaces().map((theirs) => { const b = el("button", "pod-player-pace", theirs.textContent.trim()); b.type = "button"; b.dataset.pace = theirs.dataset.pace; return b; });
  paces.append(...paceButtons);
  const varianceRow = el("label", "pod-player-variance");
  const varianceSlider = el("input", "pod-player-variance-slider");
  varianceSlider.type = "range"; varianceSlider.min = pageVariance?.min || "0"; varianceSlider.max = pageVariance?.max || "100"; varianceSlider.step = pageVariance?.step || "1";
  varianceSlider.setAttribute("aria-label", "Cadence variance amount");
  const varianceSays = el("output", "pod-player-variance-says", "");
  varianceRow.append(el("span", "", "Variance"), varianceSlider, varianceSays);
  cadenceSet.append(paces, varianceRow);
  cadence.append(cadenceBar, cadenceSet);
  more.append(scrubRow, keys, cadence);
  dock.append(line, strip, more);
  document.body.append(dock);
  html.classList.add("pod-has-player");
  // the page and the transcript sheet make room for it: its height is kept in --pod-player-h
  const measure = () => html.style.setProperty("--pod-player-h", `${Math.round(dock.getBoundingClientRect().height)}px`);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(dock);
  window.addEventListener("resize", measure);

  // ── where the voice is ──
  const length = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0);
  function indexAt(time) {
    const times = episode.times; let lo = 0, hi = times.length - 1, answer = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (times[mid] <= time + 0.05) { answer = mid; lo = mid + 1; } else hi = mid - 1; }
    return answer;
  }
  function partAt(i) { let found = -1; for (let k = 0; k < episode.parts.length; k += 1) { if (episode.parts[k].first <= i) found = k; else break; } return found; }
  function whereAt(i) {
    const total = episode.times.length, p = partAt(i);
    if (p < 0) return { turn: "", sentence: `Sentence ${i + 1} / ${total}` };
    const first = episode.parts[p].first, last = (p + 1 < episode.parts.length ? episode.parts[p + 1].first : total) - 1;
    return { turn: episode.parts[p].name, sentence: `Sentence ${i - first + 1} / ${last - first + 1}` };
  }
  let scrubbing = false; // a thumb is on the scrubber: the strip reads the spot under it, not the voice
  let marksFor = "";     // which track and length the turn marks were last drawn for
  function markTurns(total) {
    const key = `${episode.src}|${total}|${episode.parts.length}`;
    if (key === marksFor) return;
    marksFor = key;
    marks.replaceChildren();
    if (!total || episode.parts.length < 2) return;
    for (const part of episode.parts) { const mark = el("i"); mark.style.left = `${Math.min(100, (episode.times[part.first] / total) * 100)}%`; marks.append(mark); }
  }
  // before the audio is loaded the page keeps its own slider at the place it will start from (the remembered place)
  const voiceNow = (real, total) => (real ? (audio.currentTime || 0) : (Number(seek.value) / 1000) * total);
  function paint() {
    const real = length() > 0, total = length() || episode.total;
    const voice = voiceNow(real, total);
    const time = scrubbing ? (Number(scrub.value) / 1000) * total : voice;
    const has = episode.times.length > 0;
    markTurns(total);
    let where = null;
    if (has) where = whereAt(Math.max(0, indexAt(time)));
    put(turnAt, where ? (where.turn || where.sentence) : (title ? title.textContent.trim() : ""));
    put(sentenceAt, where && where.turn ? where.sentence : "");
    const waiting = !real && voice > 0.5 && !scrubbing; // a remembered place that has not reached the audio yet
    put(clock, waiting ? `Resume ${clockText(voice)}` : total ? `${clockText(time)} / ${clockText(total)}` : clockText(time));
    put(timeNow, waiting ? `Resume ${clockText(voice)}` : clockText(time));
    put(timeAll, total ? clockText(total) : "");
    const share = total ? clamp(time / total, 0, 1) : 0;
    if (!scrubbing) scrub.value = String(share * 1000);
    scrub.style.setProperty("--pod-share", share.toFixed(5));
    lineFill.style.width = `${(share * 100).toFixed(3)}%`;
    scrub.setAttribute("aria-valuetext", `${clockText(time)} of ${clockText(total)}${where ? `, ${where.turn ? `${where.turn}, ` : ""}${where.sentence}` : ""}`);
    const paused = audio.paused || audio.ended;
    dock.classList.toggle("is-playing", !paused);
    play.setAttribute("aria-label", paused ? "Play" : "Pause");
    const i = has ? Math.max(0, indexAt(voice)) : 0, p = has ? partAt(i) : -1;
    lineNext.disabled = !has || i >= episode.times.length - 1;
    turnNext.disabled = !has || !(p + 1 < episode.parts.length);
    lineBack.disabled = !has || (i === 0 && voice - episode.times[0] < 1.5);
    turnBack.disabled = lineBack.disabled;
    back15.disabled = !total || voice < 0.5;
    on30.disabled = !total || voice >= total - 1;
    paintCadence();
  }

  // ── every jump goes through the page's own slider ──
  function jumpTime(time, quiet) {
    const total = length() || episode.total;
    if (!total) return;
    const was = seek.getAttribute("step");
    seek.step = "any";
    seek.value = String(clamp(((time + 0.02) / total) * 1000, 0, 1000));
    seek.dispatchEvent(new Event("input", { bubbles: true }));
    seek.dispatchEvent(new Event("change", { bubbles: true }));
    if (was === null) seek.removeAttribute("step"); else seek.setAttribute("step", was);
    if (!quiet) document.dispatchEvent(new CustomEvent("pod:jump")); // the transcript goes back to the voice
    paint();
    setTimeout(paint, 150); // the audio's clock lands a moment after the slider moves
  }
  // a sentence or a turn, back or forward
  function skip(kind) {
    const t = episode.times;
    if (!t.length) return;
    const real = length() > 0, time = voiceNow(real, length() || episode.total), i = Math.max(0, indexAt(time)), p = partAt(i);
    if (kind === "line-next") { if (i < t.length - 1) jumpTime(t[i + 1]); }
    // back: to the start of this one, or to the one before when already at its start
    else if (kind === "line-back") jumpTime(time - t[i] > 1.5 || i === 0 ? t[i] : t[i - 1]);
    else if (kind === "turn-next") { if (p + 1 < episode.parts.length) jumpTime(t[episode.parts[p + 1].first]); }
    else if (kind === "turn-back") {
      if (p < 0) jumpTime(t[0]);
      else { const begin = t[episode.parts[p].first]; jumpTime(time - begin > 2.5 || p === 0 ? begin : t[episode.parts[p - 1].first]); }
    }
  }
  play.addEventListener("click", () => playButton.click());
  keys.addEventListener("click", (event) => { const b = event.target.closest("[data-skip]"); if (b && !b.disabled) skip(b.dataset.skip); });
  // -15 s and +30 s press the page's own two buttons
  scrubRow.addEventListener("click", (event) => {
    const b = event.target.closest("[data-nudge]"); if (!b || b.disabled) return;
    (Number(b.dataset.nudge) < 0 ? pageBack : pageOn)?.click();
    document.dispatchEvent(new CustomEvent("pod:jump"));
    paint(); setTimeout(paint, 150);
  });

  // ── the scrubber: a press or a drag anywhere on its lane; on release the episode lands on that sentence's start ──
  const THUMB = 22; // the thumb's width in px: its centre travels from half of that to the lane's width less half of that
  let heldPointer = null;
  function under(event) {
    const box = lane.getBoundingClientRect();
    const share = clamp((event.clientX - box.left - THUMB / 2) / Math.max(1, box.width - THUMB), 0, 1);
    scrub.value = String(share * 1000);
    scrubbing = true;
    dock.classList.add("is-scrubbing");
    paint();
  }
  function letGo(land) {
    if (!scrubbing) return;
    const total = length() || episode.total, time = (Number(scrub.value) / 1000) * total;
    scrubbing = false;
    dock.classList.remove("is-scrubbing");
    if (land && total) { const i = episode.times.length ? indexAt(time) : -1; jumpTime(i >= 0 ? episode.times[i] : time); }
    else paint();
  }
  lane.addEventListener("pointerdown", (event) => {
    if (event.button || !(length() || episode.total)) return;
    heldPointer = event.pointerId;
    try { lane.setPointerCapture(heldPointer); } catch { /* the drag still works while the pointer stays over the lane */ }
    under(event);
    event.preventDefault();
  });
  lane.addEventListener("pointermove", (event) => { if (heldPointer === event.pointerId) under(event); });
  lane.addEventListener("pointerup", (event) => { if (heldPointer === event.pointerId) { heldPointer = null; letGo(true); } });
  lane.addEventListener("pointercancel", (event) => { if (heldPointer === event.pointerId) { heldPointer = null; letGo(false); } });
  // the scrubber by keyboard moves the way the buttons do; a screen reader's own slider steps land the same way a drag does
  scrub.addEventListener("keydown", (event) => {
    const kind = { ArrowLeft: "line-back", ArrowDown: "line-back", ArrowRight: "line-next", ArrowUp: "line-next", PageDown: "turn-back", PageUp: "turn-next" }[event.key];
    if (kind) { event.preventDefault(); event.stopPropagation(); if (episode.times.length) skip(kind); else (/back/.test(kind) ? pageBack : pageOn)?.click(); }
    else if (event.key === "Home") { event.preventDefault(); jumpTime(0); }
    else if (event.key === "End") event.preventDefault();
  });
  scrub.addEventListener("input", () => { if (heldPointer === null) { scrubbing = true; dock.classList.add("is-scrubbing"); paint(); } });
  scrub.addEventListener("change", () => { if (heldPointer === null) letGo(true); });

  // ── cadence variance: the page's own block is the one that works; these show what it shows and press what it has ──
  function paintCadence() {
    const says = pageSays ? pageSays.textContent.trim() : "";
    put(cadenceSays, says);
    // the strip's speed is the one the page's own readout names; with no readout, the audio's own speed
    const named = says.match(/(\d+\.\d\d)×/);
    const speed = named ? named[1] : (Number.isFinite(audio.playbackRate) && audio.playbackRate > 0 ? audio.playbackRate : 1).toFixed(2);
    put(rateAt, `${says.startsWith("🎲") ? "🎲 " : ""}${speed}×`);
    const theirs = pagePaces();
    paceButtons.forEach((b, k) => b.setAttribute("aria-pressed", theirs[k]?.getAttribute("aria-pressed") === "true" ? "true" : "false"));
    if (pageVariance) {
      if (varianceSlider.value !== pageVariance.value) varianceSlider.value = pageVariance.value;
      const span = (Number(pageVariance.max) || 100) - (Number(pageVariance.min) || 0);
      varianceSlider.style.setProperty("--pod-share", (span ? (Number(pageVariance.value) - (Number(pageVariance.min) || 0)) / span : 0).toFixed(3));
      put(varianceSays, `${pageVariance.value}%`);
    }
  }
  paces.addEventListener("click", (event) => {
    const b = event.target.closest("[data-pace]"); if (!b) return;
    pagePaces().find((theirs) => theirs.dataset.pace === b.dataset.pace)?.click();
    paintCadence();
  });
  varianceSlider.addEventListener("input", () => {
    if (!pageVariance) return;
    pageVariance.value = varianceSlider.value;
    pageVariance.dispatchEvent(new Event("input", { bubbles: true }));
    paintCadence();
  });
  if (pageBlock) new MutationObserver(paintCadence).observe(pageBlock, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["aria-pressed", "data-kind"] });
  pageVariance?.addEventListener("input", paintCadence);

  // ── folding: the strip stays; the scrubber, the skips and the cadence bar go away under it ──
  let isOpen = kept("rg-player-dock-open", window.innerHeight >= 600); // a short window starts folded
  let cadenceOpen = kept("rg-player-dock-cadence-open", false);
  function setOpen(next, save) {
    isOpen = next;
    more.hidden = !next;
    dock.classList.toggle("is-folded", !next);
    const label = next ? "Fold the player down" : "Open the player";
    fold.setAttribute("aria-expanded", String(next)); fold.setAttribute("aria-label", label); fold.title = `${label} (P)`;
    if (save) keep("rg-player-dock-open", next ? "1" : "0");
    measure();
  }
  function setCadenceOpen(next, save) {
    cadenceOpen = next;
    cadenceSet.hidden = !next;
    cadence.classList.toggle("is-open", next);
    cadenceBar.setAttribute("aria-expanded", String(next));
    cadenceBar.setAttribute("aria-label", next ? "Cadence variance: hide the pace and variance controls" : "Cadence variance: show the pace and variance controls");
    if (save) keep("rg-player-dock-cadence-open", next ? "1" : "0");
    measure();
  }
  fold.addEventListener("click", () => setOpen(!isOpen, true));
  cadenceBar.addEventListener("click", () => setCadenceOpen(!cadenceOpen, true));
  setOpen(isOpen, false);
  setCadenceOpen(cadenceOpen, false);

  // ── the P key (Space, the skips and the rest are the page's own keys already) ──
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented || document.body.dataset.navDrawer === "open") return;
    const from = event.target, tag = from?.tagName || "";
    if ((/^(TEXTAREA|SELECT)$/.test(tag) || (tag === "INPUT" && from.type !== "range")) || from?.isContentEditable) return;
    if (event.key === "p" || event.key === "P") { event.preventDefault(); setOpen(!isOpen, true); }
  });

  // ── following the audio ──
  for (const type of ["timeupdate", "seeked", "play", "pause", "ended", "durationchange", "ratechange"]) audio.addEventListener(type, () => paint());
  audio.addEventListener("loadedmetadata", () => { load().then(paint); });
  for (const type of ["loadstart", "emptied"]) audio.addEventListener(type, () => { load(); });
  for (const type of ["input", "change"]) seek.addEventListener(type, () => { if (!length()) paint(); }); // a place picked before the audio is loaded
  document.addEventListener("visibilitychange", () => { if (!document.hidden) paint(); });
  if (title) new MutationObserver(() => paint()).observe(title, { childList: true, characterData: true, subtree: true });
  load();
  paint();
  measure();
}
