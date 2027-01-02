// RG Player · transcript mode · 2027-01-01 (Claude Fable · design lane)
//
// The whole episode as a page to read: every sentence in order, a heading where each part starts, the sentence being
// spoken lit. It follows the voice until it is moved by hand; then it stays where it was put and offers the way back.
// Press a sentence and the episode jumps there.
//
// It opens from the "Transcript" row under the sentence list, from its row in the drawer, and with the T key.
// Esc or ✕ closes it. V goes back to the voice.
// The sheet ends where the player begins (player-dock.js, docked to the bottom of the screen): the same player, with the
// same play, seek, skip and cadence controls, is under the transcript as under the Player page. A jump made from the
// player brings the sheet back to the voice.
//
// What it reads: the same words file the sentence list reads (the "lines" path on the episode's track in
// data/library.json), and the audio element's clock, paused state and address.
// What it touches on the page, and nothing else:
//   - #seek, the page's own slider. To jump, it sets the slider's value and sends the slider's own "input" and "change"
//     events, so app.js moves the audio exactly as it does for a finger on the slider. The slider steps in thousandths
//     of the episode, which is seconds apart on a long one, so for the moment of the jump its step is opened up and
//     then put back.
// It never sets anything on the audio element. Words go on screen with textContent only, exactly as the file has them
// (line breaks and doubled spaces folded to one space, never a word changed).

const html = document.documentElement;
const audio = document.getElementById("audio");
const seek = document.getElementById("seek");
const title = document.getElementById("track-title");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
const clockText = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m)) + ":" + String(x).padStart(2, "0"); };

if (audio) start();

function start() {
  // ── the words: found and read the way the sentence list does it ──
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
  function read(raw, cueTimes) {
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.lines) ? raw.lines : Array.isArray(raw?.segments) ? raw.segments : null;
    if (!list || !list.length) return null;
    const entries = [];
    if (typeof list[0] === "string") {
      if (!cueTimes || cueTimes.length !== list.length) return null; // wrong words under the voice are worse than none
      list.forEach((text, position) => entries.push({ t: cueTimes[position], text: tidy(text) }));
    } else {
      for (const row of list) { const t = seconds(row); if (t !== null && typeof row?.text === "string") entries.push({ t, text: tidy(row.text) }); }
    }
    if (!entries.length) return null;
    entries.sort((a, b) => a.t - b.t);
    const times = entries.map((row) => row.t);
    const headings = new Map();
    const parts = Array.isArray(raw?.parts) ? raw.parts : [];
    for (const part of parts) {
      const t = seconds(part);
      const name = typeof part?.name === "string" ? part.name : typeof part?.title === "string" ? part.title : null;
      if (t === null || !name || !tidy(name)) continue;
      let first = times.findIndex((time) => time >= t - 0.25);
      if (first < 0) first = times.length - 1;
      if (!headings.has(first)) headings.set(first, tidy(name));
    }
    return { times, texts: entries.map((row) => row.text), headings };
  }
  const cache = new Map();
  let words = null;      // { times, texts, headings } for the episode that is loaded, or null
  let wordsFor = null;   // the words file's address those came from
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
    if (next !== wordsFor) return; // another episode was picked while this one was on its way
    words = held || null;
    built = false;
    index = -1;
    html.classList.toggle("pod-has-words", Boolean(words));
    opener.hidden = !words;
    if (words) openerCount.textContent = `${words.texts.length} sentences`;
    if (open && !words) shut();
    else if (open) { build(); tick(true); }
  }

  // ── the sheet ──
  const sheet = el("div", "pod-script");
  sheet.id = "pod-script";
  sheet.hidden = true;
  sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-label", "Transcript");
  const head = el("header", "pod-script-head");
  const what = el("div", "pod-script-what");
  const kicker = el("p", "pod-script-kicker", "Transcript");
  const name = el("h2", "pod-script-title", "");
  // "With the voice" or "Browsing" sits beside the sheet's name
  const state = el("p", "pod-script-state", "With the voice");
  const top = el("div", "pod-script-top");
  top.append(kicker, state);
  what.append(top, name);
  const count = el("p", "pod-script-count", "");
  count.setAttribute("role", "status");
  const close = el("button", "pod-script-x", "✕");
  close.type = "button"; close.setAttribute("aria-label", "Close the transcript");
  head.append(what, count, close);
  const body = el("div", "pod-script-body");
  body.tabIndex = 0; body.setAttribute("aria-label", "The episode, sentence by sentence");
  const list = el("ol", "pod-script-list");
  body.append(list);
  // the way back to the voice: at the foot of the sheet, just above the player, and only while browsing
  const back = el("button", "pod-script-back");
  back.type = "button"; back.hidden = true;
  back.append(el("span", "", "↩"), el("span", "", "Back to the voice"));
  back.firstChild.setAttribute("aria-hidden", "true");
  sheet.append(head, body, back);
  document.body.append(sheet);

  // ── the row under the sentence list that opens it (it sits inside the list's own box, so it moves and hides with it) ──
  const opener = el("button", "pod-script-open");
  opener.type = "button"; opener.hidden = true;
  const openerCount = el("span", "pod-script-open-count", "");
  const openerGo = el("span", "", "›"); openerGo.setAttribute("aria-hidden", "true");
  opener.append(el("span", "pod-script-open-word", "Transcript"), openerCount, openerGo);
  const seatOpener = () => { const tape = document.querySelector(".sentence-tape"); if (tape && opener.parentElement !== tape) tape.append(opener); return Boolean(tape); };
  if (!seatOpener()) { const watch = new MutationObserver(() => { if (seatOpener()) watch.disconnect(); }); watch.observe(document.body, { childList: true, subtree: true }); }

  // ── building the page of sentences (once per episode, when the sheet is first opened) ──
  let built = false;
  let rows = [];
  function build() {
    if (built || !words) return;
    const frag = document.createDocumentFragment();
    rows = [];
    words.texts.forEach((text, i) => {
      if (words.headings.has(i)) {
        const part = el("li", "pod-script-part");
        part.append(el("span", "", words.headings.get(i)), el("time", "", clockText(words.times[i])));
        frag.append(part);
      }
      const item = el("li");
      const row = el("button", "pod-script-line");
      row.type = "button"; row.dataset.i = String(i);
      row.append(el("time", "", clockText(words.times[i])), el("span", "", text));
      item.append(row); frag.append(item); rows.push(row);
    });
    list.replaceChildren(frag);
    built = true;
    index = -1;
  }

  // ── which sentence is being spoken, and keeping it in view ──
  let index = -1;
  let following = true;
  let open = false;
  let own = 0; // when this script last scrolled the page of sentences itself
  function indexAt(time) {
    const times = words.times; let lo = 0, hi = times.length - 1, answer = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (times[mid] <= time + 0.05) { answer = mid; lo = mid + 1; } else hi = mid - 1; }
    return answer;
  }
  function toSpoken(atOnce) {
    const row = rows[Math.max(0, index)];
    if (!row) return;
    const top = Math.max(0, row.closest("li").offsetTop - body.offsetTop - body.clientHeight * 0.28); // both measured from the sheet's top
    own = performance.now();
    body.scrollTo({ top, behavior: atOnce || reduced.matches ? "auto" : "smooth" });
  }
  function paint() {
    count.textContent = words ? `${Math.max(0, index) + 1} / ${words.texts.length}` : "";
    state.textContent = following ? "With the voice" : "Browsing";
    sheet.classList.toggle("is-browsing", !following);
    back.hidden = following;
  }
  function tick(atOnce) {
    if (!open || !words || !built) return;
    const next = Math.max(0, indexAt(audio.currentTime || 0)); // before the first sentence starts, the first one is the lit one
    if (next !== index) {
      const from = Math.min(index, next), to = Math.max(index, next);
      for (let i = Math.max(0, from); i <= to && i < rows.length; i += 1) {
        rows[i].classList.toggle("is-now", i === next);
        rows[i].classList.toggle("is-past", i < next);
        if (i === next) rows[i].setAttribute("aria-current", "true"); else rows[i].removeAttribute("aria-current");
      }
      index = next;
      if (following) toSpoken(atOnce);
    } else if (atOnce && following) toSpoken(true);
    paint();
  }
  let timer = 0;
  const watchClock = () => { clearInterval(timer); if (open) timer = setInterval(tick, 200); };

  // ── moved by hand: it stays where it was put ──
  function byHand() { if (!following) return; following = false; paint(); }
  function rejoin() { following = true; toSpoken(false); paint(); }
  body.addEventListener("wheel", byHand, { passive: true });
  body.addEventListener("touchmove", byHand, { passive: true });
  body.addEventListener("keydown", (event) => { if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key) && event.target === body) byHand(); });
  let pressed = false;
  body.addEventListener("pointerdown", (event) => { pressed = event.target === body; }); // the scroll bar is part of the box itself
  window.addEventListener("pointerup", () => { pressed = false; });
  body.addEventListener("scroll", () => { if (pressed && performance.now() - own > 700) byHand(); }, { passive: true });
  back.addEventListener("click", rejoin);

  // ── press a sentence: the episode jumps there, through the page's own slider ──
  function jump(i) {
    if (!words || !seek || !(audio.duration > 0)) return;
    const was = seek.getAttribute("step");
    seek.step = "any";
    seek.value = String(Math.min(1000, ((words.times[i] + 0.02) / audio.duration) * 1000));
    seek.dispatchEvent(new Event("input", { bubbles: true }));
    seek.dispatchEvent(new Event("change", { bubbles: true })); // on this page the slider moves the audio when it is let go
    if (was === null) seek.removeAttribute("step"); else seek.setAttribute("step", was);
    following = true;
    tick(false);
    setTimeout(() => tick(false), 120); // the audio's clock lands a moment after the slider moves
  }
  list.addEventListener("click", (event) => { const row = event.target.closest(".pod-script-line"); if (row) jump(Number(row.dataset.i)); });

  // ── open and close ──
  let cameFrom = null;
  const others = () => [...document.body.children].filter((node) => node !== sheet && node.id !== "pod-player" && node.tagName !== "SCRIPT"); // the player stays live under the sheet
  function show(from) {
    if (open || !words) return;
    cameFrom = from || document.activeElement;
    build();
    name.textContent = title ? title.textContent.trim() : "";
    open = true; following = true;
    sheet.hidden = false;
    html.classList.add("pod-script-open-now");
    for (const node of others()) node.inert = true;
    tick(true);
    watchClock();
    close.focus({ preventScroll: true });
  }
  function shut() {
    if (!open) return;
    open = false;
    clearInterval(timer);
    sheet.hidden = true;
    html.classList.remove("pod-script-open-now");
    for (const node of others()) node.inert = false;
    if (cameFrom && document.contains(cameFrom)) cameFrom.focus({ preventScroll: true });
  }
  opener.addEventListener("click", () => show(opener));
  close.addEventListener("click", shut);
  document.addEventListener("pod:transcript", () => show(document.querySelector(".rg-menu-btn")));
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName || "") && event.target.type !== "range";
    if (event.key === "Escape" && open) { event.stopPropagation(); shut(); return; }
    if (typing) return;
    if ((event.key === "t" || event.key === "T") && document.body.dataset.navDrawer !== "open") { event.preventDefault(); if (open) shut(); else show(); }
    else if ((event.key === "v" || event.key === "V") && open && !following) rejoin();
  });

  for (const type of ["timeupdate", "seeked", "play", "pause", "ended"]) audio.addEventListener(type, () => tick(false));
  for (const type of ["loadedmetadata", "loadstart", "emptied"]) audio.addEventListener(type, () => { load(); });
  // a jump made from the player (a skip, the scrubber, -15 s, +30 s) brings the sheet back to the voice
  document.addEventListener("pod:jump", () => { if (!open) return; following = true; tick(false); setTimeout(() => tick(false), 160); });
  // the player under the sheet was opened or folded: the window of sentences changed height, so the spoken one is put back in place
  if ("ResizeObserver" in window) new ResizeObserver(() => { if (open && following) toSpoken(true); }).observe(body);
  if (title) new MutationObserver(() => { name.textContent = title.textContent.trim(); }).observe(title, { childList: true, characterData: true, subtree: true });
  load();
}
