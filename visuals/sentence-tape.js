// The sentence tape · 2026-12-23 (Claude Fable, on RG's word) · a standing list since 2026-12-31
//
// The words of an episode as a list that stands still. Each sentence is a row. The one being spoken is bright and sits
// at the top of a small window; when the voice moves on, the list steps once. A sentence taller than the window is
// shown a screen at a time, each screen standing still until the voice has passed it. Nothing moves sideways.
//
// The window is a plain scroller, so a finger, the wheel, the scroll bar and the keys all move it. Once it has been
// moved by hand it stays where it was put ("browsing") and a Back to the voice button shows. The button, or V, takes
// it back to the sentence being spoken. Another episode starts with the voice again.
// Keys, one press each, no Shift:   ,  one sentence up     .  one sentence down     V  back to the voice
//
// Used by the Player and the Lo-Fi Workbench: one script tag and one stylesheet link per room. (It still knows Night
// Transmission's page; that room lives in 4o's Podcast now, which has its own copy of this file.)
//
// Where the words come from: a words file per episode, named in data/library.json the same way the sentence times
// already are: a "lines" path on the track, next to its "cues" path. The format is written down in
// docs/2026-12-23_claude_for-gemini.md. This script fetches that file in the listener's browser and puts the text
// on screen with textContent. A track with no "lines" path gets no request and no list: the room looks as before.
//
// What it reads from the page: the audio element's clock, rate, paused state and address. It never sets the
// time, the rate, the source or the volume, and it never touches Web Audio.

const room = document.getElementById("visual-stage")
  ? "player"
  : document.querySelector(".transmission-console")
    ? "night"
    : document.querySelector(".wb-canvas-wrap")
      ? "workbench"
      : null;
const audio = document.getElementById(room === "workbench" ? "wb-pod-audio" : "audio");

if (room && audio) start();

function start() {
  const stage = document.getElementById("visual-stage");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");

  const tape = document.createElement("div");
  tape.className = "sentence-tape";
  tape.dataset.room = room;
  tape.hidden = true;
  tape.setAttribute("role", "group");
  tape.setAttribute("aria-label", "Sentences of this episode");
  // the state line: which sentence the voice is on, and whether the list is with the voice or was moved by hand
  const state = document.createElement("div");
  state.className = "sentence-tape-state";
  const count = document.createElement("span");
  count.className = "sentence-tape-count";
  const mode = document.createElement("span");
  mode.className = "sentence-tape-mode";
  state.append(count, mode);
  const lane = document.createElement("div");
  lane.className = "sentence-tape-lane";
  lane.tabIndex = 0;
  lane.setAttribute("aria-label", "Sentences: scroll to read back or ahead");
  const run = document.createElement("div");
  run.className = "sentence-tape-run";
  lane.append(run);
  const back = document.createElement("button");
  back.type = "button";
  back.className = "sentence-tape-back";
  back.hidden = true;
  back.title = "Back to the sentence being spoken (V)";
  back.setAttribute("aria-label", "Back to the voice");
  const backArrow = document.createElement("span");
  backArrow.setAttribute("aria-hidden", "true");
  backArrow.textContent = "↩";
  const backLong = document.createElement("span");
  backLong.className = "sentence-tape-back-long";
  backLong.textContent = "Back to the voice";
  const backShort = document.createElement("span");
  backShort.className = "sentence-tape-back-short";
  backShort.textContent = "Voice";
  back.append(backArrow, backLong, backShort);
  tape.append(state, lane, back);

  const cache = new Map(); // words file address → what it held (null when there is none)
  let wanted = null; // the words file for the audio that is loaded now
  let words = null; // { times, ends, texts, headings }
  let rows = []; // one row per sentence, in order
  let index = -1; // the sentence the voice is on
  let following = true; // false once the list was moved by hand
  let aim = null; // where the window was last sent
  let geo = null; // the spoken row's place and height in the list, measured when it changes
  let lineH = 24; // one line of words, in pixels
  let winLines = 3; // how many lines the window shows
  let gliding = false; // a step of the list's own is under way
  let glideTimer = 0;
  let reached = 0; // the furthest the voice has got inside the spoken sentence, in seconds of the audio
  const WOBBLE = 0.35; // how far back the clock may slip without the list taking it for a move back
  let loadRun = 0;
  let frame = 0;
  let clockBase = 0;
  let clockStamp = 0;

  // ── where the list sits ──────────────────────────────────────────────────────
  // Player: on phones the list goes right under the stage, above the controls, three lines tall. Wider screens carry
  // it inside the stage (two lines in the top row in the page, a row just above the track strip in full screen).
  function seat() {
    if (room === "night") {
      const grid = document.querySelector(".instrument-grid");
      if (grid && tape.nextElementSibling !== grid) grid.before(tape);
      return;
    }
    if (room === "workbench") {
      const wrap = document.querySelector(".wb-canvas-wrap");
      if (wrap && tape.previousElementSibling !== wrap) wrap.after(tape);
      return;
    }
    const full = (document.fullscreenElement || document.webkitFullscreenElement) === stage;
    if (full) {
      if (tape.parentElement !== stage) stage.append(tape);
      tape.dataset.place = "full";
      tape.style.removeProperty("--tape-left");
      tape.style.removeProperty("--tape-right");
      return;
    }
    // In the page the bottom of the stage is taken (caption, level meter, the track line riding the window edge), so
    // the words sit in the stage's top row, in the open stretch between its controls. That stretch is measured:
    // the picker's label changes length with the visual, and tablets show the Episodes button there too.
    const bounds = stage.getBoundingClientRect();
    const edges = ["#queue-button", "#visual-mode-summary", "#fullscreen-button"]
      .map((selector) => document.querySelector(selector))
      .filter((control) => control && control.getClientRects().length && getComputedStyle(control).visibility !== "hidden")
      .map((control) => control.getBoundingClientRect())
      .sort((a, b) => a.left - b.left);
    let open = null;
    for (let place = 0; place + 1 < edges.length; place += 1) {
      const left = edges[place].right + 18;
      const right = edges[place + 1].left - 18;
      if (right - left >= 280 && (!open || right - left > open.right - open.left)) open = { left, right };
    }
    if (open) {
      if (tape.parentElement !== stage) stage.append(tape);
      tape.dataset.place = "stage";
      tape.style.setProperty("--tape-left", `${Math.round(open.left - bounds.left)}px`);
      tape.style.setProperty("--tape-right", `${Math.round(bounds.right - open.right)}px`);
    } else {
      const panel = document.querySelector(".player-panel");
      if (panel && tape.parentElement !== panel) panel.prepend(tape);
      tape.dataset.place = "under";
      tape.style.removeProperty("--tape-left");
      tape.style.removeProperty("--tape-right");
    }
  }

  // ── the words file ───────────────────────────────────────────────────────────
  const site = new URL("..", import.meta.url); // this file sits in visuals/: one step up is the site's root
  let catalog = null;
  function library() {
    if (!catalog) {
      // fetched fresh, the way the rooms fetch it, so a newly added "lines" path shows up on the next load
      catalog = fetch(new URL("data/library.json", site), { cache: "no-store", headers: { Accept: "application/json" } })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => (Array.isArray(data?.tracks) ? data.tracks : []))
        .catch(() => []);
    }
    return catalog;
  }
  // the track whose audio is loaded now, found by its audio path; only a track that names a words file counts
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
    return {
      lines: new URL(track.lines, site).href,
      cues: typeof track.cues === "string" && track.cues ? new URL(track.cues, site).href : null
    };
  }

  const seconds = (row) => {
    const value = Number(row?.t ?? row?.start ?? row?.time);
    return Number.isFinite(value) && value >= 0 ? value : null;
  };
  const tidy = (text) => String(text).replace(/\s+/g, " ").trim(); // line breaks and doubled spaces only, never a word

  // Accepts: { lines: [{ t, text, end? }], parts: [{ t, name }] } · a bare list of the same rows · a bare list of
  // strings (paired by position with the episode's cue times, same count or nothing shows) · { segments: [{ start,
  // end, text }] } as a speech-to-text tool writes it.
  function read(raw, cueTimes) {
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.lines) ? raw.lines : Array.isArray(raw?.segments) ? raw.segments : null;
    if (!list || !list.length) return null;
    const entries = [];
    if (typeof list[0] === "string") {
      // wrong words under the voice are worse than none: the counts have to match
      if (!cueTimes || cueTimes.length !== list.length) return null;
      list.forEach((text, position) => entries.push({ t: cueTimes[position], end: null, text: tidy(text) }));
    } else {
      for (const row of list) {
        const t = seconds(row);
        if (t === null || typeof row?.text !== "string") continue;
        const end = Number(row.end);
        entries.push({ t, end: Number.isFinite(end) && end > t ? end : null, text: tidy(row.text) });
      }
    }
    if (!entries.length) return null;
    entries.sort((a, b) => a.t - b.t);
    const times = entries.map((row) => row.t);
    // a named part of the episode becomes a heading in the list, above its first sentence
    const headings = new Map();
    const parts = Array.isArray(raw?.parts) ? raw.parts : Array.isArray(raw?.lines) && Array.isArray(raw?.segments) ? raw.segments : [];
    for (const part of parts) {
      const t = seconds(part);
      const name = typeof part?.name === "string" ? part.name : typeof part?.title === "string" ? part.title : null;
      if (t === null || !name || !tidy(name)) continue;
      let first = times.findIndex((time) => time >= t - 0.25);
      if (first < 0) first = times.length - 1;
      if (!headings.has(first)) headings.set(first, tidy(name));
    }
    return { times, ends: entries.map((row) => row.end), texts: entries.map((row) => row.text), headings };
  }

  async function load() {
    const address = await addresses();
    const next = address ? address.lines : null;
    if (next === wanted) return;
    wanted = next;
    const mine = ++loadRun;
    show(null);
    if (!address) return;
    let held = cache.get(address.lines);
    if (held === undefined) {
      held = null;
      try {
        const response = await fetch(address.lines, { headers: { Accept: "application/json" } });
        if (response.ok) {
          const raw = await response.json();
          let cueTimes = null;
          const list = Array.isArray(raw) ? raw : raw?.lines;
          if (Array.isArray(list) && typeof list[0] === "string") {
            const cues = address.cues ? await fetch(address.cues, { headers: { Accept: "application/json" } }) : null;
            if (cues?.ok) {
              const numbers = await cues.json();
              cueTimes = Array.isArray(numbers) ? numbers.filter((n) => typeof n === "number" && Number.isFinite(n)) : null;
            }
          }
          held = read(raw, cueTimes);
        }
      } catch {
        held = null;
      }
      cache.set(address.lines, held);
    }
    if (mine !== loadRun) return;
    show(held);
  }

  // ── the list ─────────────────────────────────────────────────────────────────
  // every sentence of the episode is a row from the start, so the list can be read back and ahead
  function build() {
    const all = document.createDocumentFragment();
    rows = [];
    words.texts.forEach((text, position) => {
      const heading = words.headings.get(position);
      if (heading) {
        const head = document.createElement("div");
        head.className = "sentence-tape-heading";
        head.setAttribute("aria-hidden", "true");
        head.textContent = heading;
        all.append(head);
      }
      const row = document.createElement("div");
      row.className = "sentence-tape-line is-next";
      row.setAttribute("aria-hidden", "true");
      row.textContent = text;
      rows.push(row);
      all.append(row);
    });
    run.textContent = "";
    run.append(all);
  }

  function show(next) {
    words = next;
    index = -1;
    aim = null;
    geo = null;
    following = true;
    rows = [];
    run.textContent = "";
    tape.hidden = !words;
    if (!words) {
      stop();
      paint();
      return;
    }
    build();
    seat();
    resync();
    measure();
    draw(performance.now(), true);
    if (!audio.paused) go();
  }

  function lineAt(time) {
    const times = words.times;
    let low = 0;
    let high = times.length - 1;
    let found = 0;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (times[middle] <= time + 0.04) { found = middle; low = middle + 1; } else high = middle - 1;
    }
    return found;
  }

  // the spoken sentence is bright, the ones before it are dimmer than the ones still to come
  function mark(current) {
    const from = index < 0 ? 0 : Math.min(index, current);
    const to = index < 0 ? current : Math.max(index, current);
    for (let position = from; position <= to && position < rows.length; position += 1) {
      const row = rows[position];
      row.className = `sentence-tape-line ${position < current ? "is-past" : position === current ? "is-now" : "is-next"}`;
      if (position === current) row.removeAttribute("aria-hidden"); else row.setAttribute("aria-hidden", "true");
    }
    index = current;
    place();
    paint();
  }

  // the window's size in lines, and where the spoken row sits in the list
  function measure() {
    lineH = parseFloat(getComputedStyle(lane).lineHeight) || 24;
    winLines = Math.max(1, Math.round(lane.clientHeight / lineH));
    place();
  }
  function place() {
    const row = rows[index];
    if (!row) { geo = null; return; }
    const top = run.getBoundingClientRect().top; // both move with the list, so the difference is the row's place in it
    const box = row.getBoundingClientRect();
    const head = words.headings.has(index) ? row.previousElementSibling : null;
    const headBox = head ? head.getBoundingClientRect() : null;
    geo = { top: box.top - top, height: box.height, headTop: headBox ? headBox.top - top : null, headHeight: headBox ? headBox.height : 0 };
  }
  // Where the window should be for the spoken sentence. A sentence that fits sits at the top (with its part's name
  // above it when there is room). A taller one is shown a screen at a time: the screen that holds the line being spoken.
  function target(along) {
    if (!geo) return 0;
    const lines = Math.max(1, Math.round(geo.height / lineH));
    if (lines > winLines) {
      const perScreen = winLines >= 3 ? winLines - 1 : winLines; // a window of three lines or more keeps one line from the screen before
      const spoken = Math.min(lines - 1, Math.floor(along * lines));
      return Math.round(geo.top + Math.min(Math.floor(spoken / perScreen) * perScreen, lines - winLines) * lineH);
    }
    if (geo.headTop !== null && winLines >= 3 && lines + Math.round(geo.headHeight / lineH) <= winLines) return Math.round(geo.headTop);
    return Math.round(geo.top);
  }
  // One step of the list's own: a fifth of a second, so the words are at rest nearly all the time. At once when
  // motion is turned down, when the way is long (a seek, another part of the episode) or when the page is not showing.
  const STEP_MS = 220;
  let stepFrame = 0;
  function glide(top, atOnce) {
    cancelAnimationFrame(stepFrame);
    clearTimeout(glideTimer);
    gliding = true;
    const from = lane.scrollTop;
    const far = Math.abs(from - top) > lane.clientHeight * 6;
    if (atOnce || far || still.matches || document.hidden) {
      lane.scrollTop = top;
      glideTimer = setTimeout(() => { gliding = false; }, 250);
      return;
    }
    const began = performance.now();
    const move = (now) => {
      const part = Math.min(1, Math.max(0, (now - began) / STEP_MS)); // a frame's own time can be a hair before the step began
      lane.scrollTop = from + (top - from) * (1 - Math.pow(1 - part, 3));
      if (part < 1) stepFrame = requestAnimationFrame(move);
    };
    stepFrame = requestAnimationFrame(move);
    glideTimer = setTimeout(() => { gliding = false; }, STEP_MS + 250);
  }

  // the state line and the Back to the voice button
  function paint() {
    count.textContent = words && rows.length ? `${Math.max(1, index + 1)} / ${rows.length}` : "";
    mode.textContent = following ? "with the voice" : "browsing";
    tape.classList.toggle("is-browsing", !following);
    back.hidden = following || !words;
  }
  // moved by hand: the list stays where it was put
  function byHand() {
    if (!words || !following) return;
    cancelAnimationFrame(stepFrame); // a step of the list's own that is under way gives way to the hand
    following = false;
    paint();
  }
  function rejoin() {
    if (!words) return;
    following = true;
    aim = null;
    paint();
    draw(performance.now());
  }
  // , and . : the window goes one sentence up or down, and stays there
  function stepBy(direction) {
    if (!words || !rows.length) return;
    const top = run.getBoundingClientRect().top;
    const edge = lane.getBoundingClientRect().top;
    let at = rows.findIndex((row) => row.getBoundingClientRect().bottom > edge + 2);
    if (at < 0) at = rows.length - 1;
    const cut = rows[at].getBoundingClientRect().top < edge - 2; // the top row's own start is above the window
    const next = Math.max(0, Math.min(rows.length - 1, direction < 0 ? (cut ? at : at - 1) : at + 1));
    following = false;
    paint();
    glide(Math.round(rows[next].getBoundingClientRect().top - top));
  }
  // What counts as a hand on the list: the wheel, a finger, the scrolling keys while the list has the focus, and a
  // mouse held down on it while it scrolls (the scroll bar dragged). A scroll with none of those is the list's own
  // step, or the browser fitting the list to a new size, and leaves it with the voice.
  let pressed = false;
  lane.addEventListener("wheel", byHand, { passive: true });
  lane.addEventListener("touchstart", byHand, { passive: true });
  lane.addEventListener("keydown", (event) => { if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key)) byHand(); });
  lane.addEventListener("pointerdown", (event) => { if (event.pointerType === "mouse") pressed = true; });
  window.addEventListener("pointerup", () => { pressed = false; });
  window.addEventListener("pointercancel", () => { pressed = false; });
  lane.addEventListener("scroll", () => { if (pressed && !gliding) byHand(); }, { passive: true });
  back.addEventListener("click", rejoin);
  document.addEventListener("keydown", (event) => {
    if (!words || tape.hidden || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || !event.key) return;
    const from = event.target;
    const typing = from instanceof HTMLTextAreaElement || from instanceof HTMLSelectElement || from?.isContentEditable
      || (from instanceof HTMLInputElement && !["range", "checkbox", "radio", "button"].includes(from.type));
    if (typing) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === "v") rejoin();
    else if (key === ",") stepBy(-1);
    else if (key === ".") stepBy(1);
    else return;
    event.preventDefault();
  });

  // The audio element's clock can step in coarse jumps on some browsers. Between its steps the list runs on the
  // screen's clock at the audio's own rate, and leans back onto the element's time so the two never part.
  function resync() {
    clockBase = audio.currentTime || 0;
    clockStamp = performance.now();
  }
  function clock(stamp) {
    const real = audio.currentTime || 0;
    if (audio.paused || audio.seeking) { clockBase = real; clockStamp = stamp; return real; }
    const rate = audio.playbackRate || 1;
    let guess = clockBase + ((stamp - clockStamp) / 1000) * rate;
    if (Math.abs(real - guess) > 0.18) { clockBase = real; clockStamp = stamp; return real; }
    clockBase += (real - guess) * 0.06;
    guess = clockBase + ((stamp - clockStamp) / 1000) * rate;
    return guess;
  }

  function draw(stamp, atOnce) {
    if (!words) return;
    const time = clock(stamp);
    let current = lineAt(time);
    // The clock can wobble back a little (it is steadied between the audio element's coarse steps). A list that stands
    // still would show that as a step back and forth, so a wobble moves nothing: the sentence only goes back when the
    // time is clearly before its start, and inside a sentence the furthest point reached is what counts.
    if (index >= 0 && current === index - 1 && time > words.times[index] - WOBBLE) current = index;
    if (current !== index) { mark(current); reached = time; }
    else if (time > reached || time < reached - WOBBLE) reached = time;
    tape.classList.toggle("is-waiting", time < words.times[0] - 0.05);
    const begins = words.times[current];
    const after = current + 1 < words.times.length
      ? words.times[current + 1]
      : Number.isFinite(audio.duration) && audio.duration > begins ? audio.duration : begins + 6;
    // how far through the sentence the voice is: by its own end time when the file gives one, otherwise by the
    // time to the next sentence, held to a speaking pace so a long pause after it does not hold a screen back
    const spoken = words.ends[current] !== null
      ? words.ends[current] - begins
      : Math.max(1.2, words.texts[current].length * 0.085);
    const length = Math.max(0.4, Math.min(after - begins, spoken));
    const along = Math.min(1, Math.max(0, (reached - begins) / length));
    const top = target(along);
    if (top !== aim) {
      aim = top;
      if (following) glide(top, atOnce);
    }
  }

  function loop(stamp) {
    frame = 0;
    draw(stamp);
    if (words && !audio.paused && !document.hidden) frame = requestAnimationFrame(loop);
  }
  function go() {
    if (!frame && words && !document.hidden) frame = requestAnimationFrame(loop);
  }
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
  const once = () => { resync(); draw(performance.now()); };

  audio.addEventListener("loadstart", load);
  audio.addEventListener("loadedmetadata", () => { load(); once(); });
  audio.addEventListener("emptied", load);
  audio.addEventListener("playing", () => { resync(); go(); });
  audio.addEventListener("play", () => { resync(); go(); });
  audio.addEventListener("pause", () => { stop(); once(); });
  audio.addEventListener("ended", () => { stop(); once(); });
  audio.addEventListener("seeking", once); // a paused seek may not finish until play: show the new place right away
  audio.addEventListener("seeked", once);
  audio.addEventListener("ratechange", resync);
  audio.addEventListener("timeupdate", () => { if (!frame) draw(performance.now()); }); // paused
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else if (!audio.paused) { resync(); go(); } else once(); });

  // the window changed size or place: measure again and put the list back on its spot without a glide
  const settle = () => { seat(); if (words) { measure(); aim = null; draw(performance.now(), true); } };
  window.addEventListener("resize", settle, { passive: true });
  document.addEventListener("fullscreenchange", settle);
  document.addEventListener("webkitfullscreenchange", settle);
  if ("ResizeObserver" in window) new ResizeObserver(() => { if (words) { measure(); aim = null; draw(performance.now(), true); } }).observe(lane);
  // the picker's label gets longer or shorter when the visual changes: seat the list again
  const pickerLabel = document.getElementById("visual-mode-summary");
  if (pickerLabel && "ResizeObserver" in window) new ResizeObserver(settle).observe(pickerLabel);
  document.fonts?.ready?.then(() => { if (words) { measure(); aim = null; draw(performance.now(), true); } });

  seat();
  load();
}
