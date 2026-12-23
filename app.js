import { ArtworkVisualizer } from "./visualizer.js?v=20261222-4";
import { resolveReleaseArtwork, resolveTrackAudio } from "./media-provider.js?v=20260901-3";

const elements = {
  audio: document.querySelector("#audio"),
  identityMark: document.querySelector("#identity-mark"),
  identityName: document.querySelector("#identity-name"),
  identitySubtitle: document.querySelector("#identity-subtitle"),
  railBrand: document.querySelector("#rail-brand"),
  artistName: document.querySelector("#artist-name"),
  trackTotal: document.querySelector("#track-total"),
  releaseTotal: document.querySelector("#release-total"),
  runtimeTotal: document.querySelector("#runtime-total"),
  railTrackCount: document.querySelector("#rail-track-count"),
  stage: document.querySelector("#visual-stage"),
  canvas: document.querySelector("#visualizer-canvas"),
  liquidCanvas: document.querySelector("#liquid-chrome-canvas"),
  liquidFallbackCanvas: document.querySelector("#liquid-chrome-fallback"),
  artWash: document.querySelector("#art-wash"),
  stageCover: document.querySelector("#stage-cover"),
  releaseYear: document.querySelector("#release-year"),
  releaseName: document.querySelector("#release-name"),
  trackList: document.querySelector("#track-list"),
  catalogRail: document.querySelector("#catalog-rail"),
  catalogScroll: document.querySelector("#catalog-scroll"),
  trackTitle: document.querySelector("#track-title"),
  nowRelease: document.querySelector("#now-release"),
  playbackStatus: document.querySelector("#playback-status"),
  trackPosition: document.querySelector("#track-position"),
  releaseCount: document.querySelector("#release-count"),
  releaseLink: document.querySelector("#release-link"),
  rightsCredit: document.querySelector("#rights-credit"),
  trackSourceLink: document.querySelector("#track-source-link"),
  catalogRights: document.querySelector("#catalog-rights"),
  archiveCredit: document.querySelector("#archive-credit"),
  paletteSwatches: document.querySelector("#palette-swatches"),
  playButton: document.querySelector("#play-button"),
  previousButton: document.querySelector("#previous-button"),
  nextButton: document.querySelector("#next-button"),
  skipBackButton: document.querySelector("#skip-back-button"),
  skipForwardButton: document.querySelector("#skip-forward-button"),
  seek: document.querySelector("#seek"),
  elapsed: document.querySelector("#elapsed"),
  duration: document.querySelector("#duration"),
  muteButton: document.querySelector("#mute-button"),
  volume: document.querySelector("#volume"),
  volumeValue: document.querySelector("#volume-value"),
  audioFormat: document.querySelector("#audio-format"),
  shareButton: document.querySelector("#share-button"),
  queueButton: document.querySelector("#queue-button"),
  queueClose: document.querySelector("#queue-close"),
  queueBackdrop: document.querySelector("#queue-backdrop"),
  intensityButtons: [...document.querySelectorAll("[data-intensity]")],
  filterButtons: [...document.querySelectorAll("[data-filter]")],
  varianceBlock: document.querySelector("#variance-block"),
  varianceReadout: document.querySelector("#variance-readout"),
  varianceSlider: document.querySelector("#variance-slider"),
  variancePercent: document.querySelector("#variance-percent"),
  paceButtons: [...document.querySelectorAll("[data-pace]")],
  visualModeControl: document.querySelector("#visual-mode-control"),
  visualModeSummary: document.querySelector("#visual-mode-summary"),
  visualModeLabel: document.querySelector("#visual-mode-label"),
  visualModeButtons: [...document.querySelectorAll("[data-visual-mode]")],
  visualModeBackdrop: document.querySelector("#visual-mode-backdrop"),
  visualModeClose: document.querySelector("#visual-mode-close"),
  fullscreenButton: document.querySelector("#fullscreen-button"),
  toast: document.querySelector("#toast"),
  themeColor: document.querySelector('meta[name="theme-color"]'),
  bassMeter: document.querySelector("#bass-meter"),
  midMeter: document.querySelector("#mid-meter"),
  trebleMeter: document.querySelector("#treble-meter")
};

const state = {
  catalog: null,
  releases: new Map(),
  currentIndex: 0,
  isSeeking: false,
  wasPlayingBeforeSeek: false,
  lastVolume: 0.82,
  visualIntensity: "high",
  visualMode: "hex-field",
  catalogFilter: "all",
  varianceAmount: 35,
  podcastPace: 1.15,
  activeSwingCues: null,
  activeSwingCueIndex: -1,
  activeSwingRate: 1.0,
  swingWatchTimer: null,
  swingLoadRun: 0,
  lastSavedPosAt: 0,
  pendingResumeTime: 0,
  toastTimer: null
};

function posStorageKey(trackId) {
  return `rg-player-pos:${trackId}`;
}

function getSavedPosition(trackId) {
  try {
    const n = Number(localStorage.getItem(posStorageKey(trackId)));
    return Number.isFinite(n) && n > 8 ? n : 0;
  } catch {
    return 0;
  }
}

function savePosition(trackId, seconds, duration) {
  if (!trackId || !Number.isFinite(seconds)) return;
  try {
    if (Number.isFinite(duration) && duration > 30 && seconds >= duration - 15) {
      localStorage.removeItem(posStorageKey(trackId));
      return;
    }
    if (seconds > 8) {
      localStorage.setItem(posStorageKey(trackId), String(Math.floor(seconds)));
    }
  } catch {}
}

function skipBy(deltaSeconds) {
  const track = state.catalog?.tracks?.[state.currentIndex];
  const dur = Number.isFinite(elements.audio.duration) && elements.audio.duration > 0
    ? elements.audio.duration
    : ((track?.durationMs || 0) / 1000);
  if (!dur || dur <= 0) return;
  const baseTime = Number.isFinite(elements.audio.duration) && elements.audio.duration > 0
    ? (elements.audio.currentTime || 0)
    : (state.pendingResumeTime || 0);
  const next = Math.max(0, Math.min(dur - 0.5, baseTime + deltaSeconds));
  if (Number.isFinite(elements.audio.duration) && elements.audio.duration > 0) {
    elements.audio.currentTime = next;
    updateTimeline();
    if (!elements.audio.paused) stepSwingCue(true);
  } else {
    state.pendingResumeTime = next;
    elements.elapsed.textContent = formatTime(next);
    const pct = Math.max(0, Math.min(1, next / dur));
    elements.seek.value = String(Math.round(pct * 1000));
    elements.seek.style.setProperty("--range-fill", `${pct * 100}%`);
  }
  if (track) savePosition(track.id, next, dur);
  showToast(deltaSeconds < 0 ? `Rewound ${Math.abs(deltaSeconds)}s` : `Skipped +${deltaSeconds}s`);
}

const swingCuesCache = new Map();

const visualizer = new ArtworkVisualizer({
  canvas: elements.canvas,
  liquidCanvas: elements.liquidCanvas,
  liquidFallbackCanvas: elements.liquidFallbackCanvas,
  audio: elements.audio,
  stage: elements.stage,
  meters: {
    bass: elements.bassMeter,
    mids: elements.midMeter,
    treble: elements.trebleMeter
  }
});

function formatTime(seconds, roundSeconds = false) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const wholeSeconds = roundSeconds ? Math.round(seconds) : Math.floor(seconds);
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const remaining = wholeSeconds % 60;
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${remaining.toString().padStart(2, "0")}`;
  }
  return `${minutes}:${remaining.toString().padStart(2, "0")}`;
}

// ── Orb-Style Podcast Cadence Variance Engine (Resonance Hour cues.json) ──
function applyPitchPreserve(el) {
  if (!el) return;
  try { el.preservesPitch = true; } catch {}
  try { el.webkitPreservesPitch = true; } catch {}
  try { el.mozPreservesPitch = true; } catch {}
}

function stopSwingWatch() {
  if (state.swingWatchTimer !== null) {
    window.clearInterval(state.swingWatchTimer);
    state.swingWatchTimer = null;
  }
}

function isPodcastTrack(track) {
  return Boolean(track && (track.kind === "podcast" || track.cues));
}

function rollSwingRate() {
  const amt = Math.max(0, Math.min(100, Number(state.varianceAmount) || 0)) / 100;
  if (amt <= 0) return state.podcastPace;
  // Clean vocal window: avoids dropping far below 0.94x where browser preservesPitch time-stretch creates metallic echo!
  const lo = Math.max(0.93, 1 - amt * 0.07);
  const hi = 1 + amt * 0.24;
  const factor = lo + Math.random() * (hi - lo);
  return Math.round(Math.max(0.85, Math.min(1.65, state.podcastPace * factor)) * 100) / 100;
}

function cueIndexAt(cues, timeSec) {
  let lo = 0;
  let hi = cues.length - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid] <= timeSec + 0.04) { ans = mid; lo = mid + 1; }
    else hi = mid - 1;
  }
  return ans;
}

function updateVarianceUi(lineIdx = -1, totalLines = 0) {
  const track = state.catalog?.tracks?.[state.currentIndex];
  const pod = isPodcastTrack(track);
  if (elements.varianceBlock) elements.varianceBlock.dataset.kind = pod ? "podcast" : "music";
  if (elements.varianceSlider && Number(elements.varianceSlider.value) !== state.varianceAmount) {
    elements.varianceSlider.value = String(state.varianceAmount);
  }
  if (elements.variancePercent) elements.variancePercent.textContent = `${state.varianceAmount}%`;
  elements.paceButtons.forEach((btn) => {
    btn.setAttribute("aria-pressed", String(Math.abs(Number(btn.dataset.pace) - state.podcastPace) < 0.01));
  });
  if (!elements.varianceReadout) return;
  if (!pod) {
    elements.varianceReadout.textContent = "Music · native 1.00×";
    return;
  }
  if (state.varianceAmount <= 0) {
    elements.varianceReadout.textContent = `Steady · ${state.podcastPace.toFixed(2)}×`;
    return;
  }
  const lineTag = totalLines > 0 && lineIdx >= 0 ? ` · L${lineIdx + 1}/${totalLines}` : "";
  elements.varianceReadout.textContent = `🎲 ${state.activeSwingRate.toFixed(2)}×${lineTag}`;
}

function applyCleanPlaybackRate(rate) {
  const safeRate = Math.round(Math.max(0.75, Math.min(1.85, Number(rate) || 1.0)) * 100) / 100;
  applyPitchPreserve(elements.audio);
  if (Math.abs((elements.audio.playbackRate || 1) - safeRate) >= 0.005) {
    try { elements.audio.playbackRate = safeRate; } catch {}
  }
}

function stepSwingCue(force = false) {
  const track = state.catalog?.tracks?.[state.currentIndex];
  if (!isPodcastTrack(track)) return;
  const cues = state.activeSwingCues;
  if (state.varianceAmount <= 0) {
    state.activeSwingRate = state.podcastPace;
    applyCleanPlaybackRate(state.podcastPace);
    updateVarianceUi(state.activeSwingCueIndex, cues?.length || 0);
    return;
  }
  if (!force && elements.audio.paused) return;
  if (!cues?.length) {
    state.activeSwingRate = state.podcastPace;
    applyCleanPlaybackRate(state.podcastPace);
    updateVarianceUi();
    return;
  }
  const idx = cueIndexAt(cues, elements.audio.currentTime || 0);
  if (!force && idx === state.activeSwingCueIndex) return;
  state.activeSwingCueIndex = idx;
  state.activeSwingRate = rollSwingRate();
  if (!elements.audio.paused) {
    applyCleanPlaybackRate(state.activeSwingRate);
  }
  updateVarianceUi(idx, cues.length);
}

function startSwingWatch() {
  stopSwingWatch();
  const track = state.catalog?.tracks?.[state.currentIndex];
  if (!isPodcastTrack(track)) return;
  state.swingWatchTimer = window.setInterval(() => stepSwingCue(false), 120);
}

async function prepareTrackVariance(track) {
  state.swingLoadRun += 1;
  const run = state.swingLoadRun;
  stopSwingWatch();
  state.activeSwingCues = null;
  state.activeSwingCueIndex = -1;
  state.activeSwingRate = 1.0;

  // Songs ALWAYS stay untouched at native 1.00x!
  if (!isPodcastTrack(track)) {
    try { elements.audio.playbackRate = 1.0; } catch {}
    updateVarianceUi();
    return;
  }

  applyPitchPreserve(elements.audio);
  state.activeSwingRate = state.podcastPace;
  try { elements.audio.playbackRate = state.podcastPace; } catch {}
  updateVarianceUi();

  if (!track.cues) {
    visualizer.setCues(null);
    return;
  }
  if (swingCuesCache.has(track.cues)) {
    state.activeSwingCues = swingCuesCache.get(track.cues);
    visualizer.setCues(state.activeSwingCues);
    stepSwingCue(true);
    if (!elements.audio.paused) startSwingWatch();
    return;
  }
  try {
    const r = await fetch(track.cues, { headers: { Accept: "application/json" } });
    if (!r.ok) return;
    const arr = await r.json();
    if (run !== state.swingLoadRun) return;
    const clean = Array.isArray(arr) ? arr.filter((n) => typeof n === "number" && Number.isFinite(n)) : [];
    if (!clean.length) return;
    swingCuesCache.set(track.cues, clean);
    state.activeSwingCues = clean;
    visualizer.setCues(clean);
    stepSwingCue(true);
    if (!elements.audio.paused) startSwingWatch();
  } catch {
    visualizer.setCues(null);
    updateVarianceUi();
  }
}

function setVarianceAmount(val, { persist = true } = {}) {
  state.varianceAmount = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
  if (persist) {
    try { localStorage.setItem("rg-player-variance-amount", String(state.varianceAmount)); } catch {}
  }
  stepSwingCue(true);
  updateVarianceUi(state.activeSwingCueIndex, state.activeSwingCues?.length || 0);
}

function setPodcastPace(pace, { persist = true } = {}) {
  const num = Number(pace);
  state.podcastPace = [0.85, 1, 1.15, 1.3].includes(num) ? num : 1.15;
  if (persist) {
    try { localStorage.setItem("rg-player-podcast-pace", String(state.podcastPace)); } catch {}
  }
  stepSwingCue(true);
  updateVarianceUi(state.activeSwingCueIndex, state.activeSwingCues?.length || 0);
}

function setCatalogFilter(filter) {
  const normalized = ["all", "music", "podcast"].includes(filter) ? filter : "all";
  state.catalogFilter = normalized;
  elements.filterButtons.forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.filter === normalized));
  });
  let shown = 0;
  elements.trackList.querySelectorAll(".track-item").forEach((item) => {
    const kind = item.dataset.kind || "music";
    const visible = normalized === "all" || normalized === kind;
    item.hidden = !visible;
    if (visible) shown += 1;
  });
  elements.railTrackCount.textContent = String(shown).padStart(2, "0");
}

function releaseDisplayName(release) {
  return release.displayTitle || release.title;
}

function artworkPath(release) {
  return resolveReleaseArtwork(state.catalog, release);
}

function trackRights(track) {
  return { ...state.catalog.rights?.defaults, ...track.rights };
}

function updateRights(track) {
  const rights = trackRights(track);
  elements.rightsCredit.textContent = rights.credit || "Rights information unavailable.";
  elements.trackSourceLink.href = rights.sourceUrl || track.youtubeUrl;
  elements.trackSourceLink.textContent = rights.sourceLabel || "Track source ↗";
}

function hydrateCatalogChrome() {
  const artistName = state.catalog.artist?.name || "RG Player";
  const initials = "RG";
  const trackCount = state.catalog.tracks.length;
  const lofiCount = state.lofiCount || 0;
  const runtimeSeconds = state.catalog.tracks.reduce((total, track) => total + (track.durationMs || 0), 0) / 1000;
  elements.identityMark.textContent = initials;
  elements.identityName.textContent = artistName;
  elements.identitySubtitle.textContent = state.catalog.subtitle || "4o Resonance Hour · Audio-reactive listening room";
  elements.railBrand.textContent = "Resonance Hour";
  elements.artistName.textContent = artistName;
  elements.trackTotal.textContent = String(trackCount).padStart(2, "0");
  elements.releaseTotal.textContent = String(lofiCount).padStart(2, "0");
  elements.runtimeTotal.textContent = formatTime(runtimeSeconds, true);
  elements.railTrackCount.textContent = String(trackCount).padStart(2, "0");
  elements.railTrackCount.setAttribute("aria-label", `${trackCount} episodes`);
}

function showToast(message) {
  window.clearTimeout(state.toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.add("is-visible");
  state.toastTimer = window.setTimeout(() => elements.toast.classList.remove("is-visible"), 1800);
}

function downloadCalibration() {
  const capture = visualizer.exportTelemetry();
  const trackId = capture.frames.at(-1)?.trackId || state.catalog?.tracks[state.currentIndex]?.id || "session";
  const blob = new Blob([JSON.stringify(capture, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `rg-player-${trackId}-visualizer-telemetry.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

function setStatus(message) {
  elements.playbackStatus.textContent = message;
}

function setVisualIntensity(mode, { persist = true } = {}) {
  const normalized = mode === "standard" ? "standard" : "high";
  state.visualIntensity = normalized;
  visualizer.setIntensity(normalized === "high" ? 1.72 : 1);
  elements.intensityButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.intensity === normalized));
  });

  if (persist) {
    try {
      localStorage.setItem("rg-player-visual-intensity", normalized);
    } catch {
      // The preference is optional; the visualizer still defaults to High.
    }
  }
}

function setVisualMode(mode, { persist = true } = {}) {
  const modes = {
    "hex-field": "Hex Field",
    "liquid-chrome": "Liquid Chrome"
  };
  const normalized = Object.hasOwn(modes, mode) ? mode : "hex-field";
  state.visualMode = normalized;
  visualizer.setMode(normalized);
  elements.visualModeLabel.textContent = modes[normalized];
  elements.visualModeButtons.forEach((button) => {
    const active = button.dataset.visualMode === normalized;
    button.setAttribute("aria-pressed", String(active));
    const stateLabel = button.querySelector(".visual-mode-state");
    if (stateLabel) stateLabel.textContent = active ? "Active" : "View";
  });
  const menuWasOpen = elements.visualModeControl.open;
  setModeMenuOpen(false, { restoreFocus: menuWasOpen });

  if (persist) {
    try {
      localStorage.setItem("rg-player-visual-mode", normalized);
    } catch {
      // The preference is optional; Hex Field remains the default.
    }
  }
}

function setModeMenuOpen(open, { restoreFocus = false } = {}) {
  const expanded = Boolean(open);
  elements.visualModeControl.open = expanded;
  elements.visualModeSummary.setAttribute("aria-expanded", String(expanded));
  document.body.dataset.modeMenuOpen = String(expanded);
  if (expanded && window.innerWidth <= 620) {
    requestAnimationFrame(() => {
      const active = elements.visualModeButtons.find((button) => button.getAttribute("aria-pressed") === "true");
      (active || elements.visualModeClose).focus({ preventScroll: true });
    });
  } else if (!expanded && restoreFocus) {
    elements.visualModeSummary.focus({ preventScroll: true });
  }
}

function setQueueOpen(open, { restoreFocus = false } = {}) {
  // On mobile, the Resonance Hour episode playlist is always visible inline right below the player.
  document.body.dataset.queueOpen = "false";
  elements.queueButton?.setAttribute("aria-expanded", "false");
  elements.catalogRail?.removeAttribute("aria-hidden");
  if (open && elements.catalogRail) {
    elements.catalogRail.scrollIntoView({ behavior: "smooth", block: "start" });
  } else if (!open && restoreFocus) {
    elements.queueButton?.focus({ preventScroll: true });
  }
}

function applyPalette(release) {
  const root = document.documentElement;
  const palette = release.palette;
  root.style.setProperty("--bg", palette.background);
  root.style.setProperty("--surface", palette.surface);
  root.style.setProperty("--primary", palette.primary);
  root.style.setProperty("--secondary", palette.secondary);
  root.style.setProperty("--accent", palette.accent);
  root.style.setProperty("--highlight", palette.highlight);
  root.style.setProperty("--artwork-image", `url("${artworkPath(release)}")`);
  elements.themeColor.setAttribute("content", palette.background);
  visualizer.setPalette(palette);
  visualizer.setArtwork(artworkPath(release));

  elements.paletteSwatches.replaceChildren(...palette.colors.map((color) => {
    const swatch = document.createElement("span");
    swatch.className = "palette-swatch";
    swatch.dataset.color = color;
    swatch.style.backgroundColor = color;
    swatch.setAttribute("title", color);
    return swatch;
  }));
}

function updateMediaSession(track, release) {
  if (!("mediaSession" in navigator) || !("MediaMetadata" in window)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.artist,
    album: releaseDisplayName(release),
    artwork: [
      {
        src: new URL(artworkPath(release), window.location.href).href,
        sizes: `${release.artwork.width || 1200}x${release.artwork.height || 1200}`,
        type: release.artwork.mimeType || "image/jpeg"
      }
    ]
  });
}

function updateTrackButtons() {
  elements.trackList.querySelectorAll(".track-select").forEach((button, index) => {
    button.setAttribute("aria-current", String(index === state.currentIndex));
  });
}

function updateUrl(track) {
  const url = new URL(window.location.href);
  url.searchParams.set("track", track.id);
  window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
}

function transitionCover(release, track) {
  elements.stageCover.classList.add("is-changing");
  const image = new Image();
  image.onload = () => {
    elements.stageCover.src = artworkPath(release);
    elements.stageCover.alt = `${release.title} cover art`;
    requestAnimationFrame(() => elements.stageCover.classList.remove("is-changing"));
  };
  image.onerror = () => elements.stageCover.classList.remove("is-changing");
  image.src = artworkPath(release);
  elements.stageCover.dataset.track = track.id;
}

async function selectTrack(index, { autoplay = false, updateHistory = true } = {}) {
  const tracks = state.catalog.tracks;
  const boundedIndex = (index + tracks.length) % tracks.length;
  const track = tracks[boundedIndex];
  const release = state.releases.get(track.releaseId);
  const releaseIndex = state.catalog.releases.findIndex((candidate) => candidate.id === release.id);
  const changedTrack = boundedIndex !== state.currentIndex || !elements.audio.src;

  state.currentIndex = boundedIndex;
  visualizer.setTrack(boundedIndex, tracks.length, track.id);
  applyPalette(release);
  updateTrackButtons();
  transitionCover(release, track);

  const displayDate = track.shortTitle || track.title;
  const epNum = track.episodeNumber ? `Ep. ${String(track.episodeNumber).padStart(2, "0")}` : `Ep. ${String(tracks.length - boundedIndex).padStart(2, "0")}`;
  const runtimeLabel = formatTime(track.durationMs / 1000, track.durationMs % 1000 !== 0);

  elements.trackTitle.textContent = displayDate;
  elements.artistName.textContent = track.dateLabel ? `${track.dateLabel} · ${runtimeLabel}` : track.artist;
  elements.nowRelease.textContent = isPodcastTrack(track) ? `4o Resonance Hour · ${epNum}` : releaseDisplayName(release);
  elements.releaseYear.textContent = track.dateLabel || release.releaseDate.slice(0, 4);
  elements.releaseName.textContent = isPodcastTrack(track) ? `4o Resonance Hour · ${epNum}` : releaseDisplayName(release);
  elements.trackPosition.textContent = `${String(boundedIndex + 1).padStart(2, "0")} / ${String(tracks.length).padStart(2, "0")}`;
  elements.releaseCount.textContent = `Episode ${String(boundedIndex + 1).padStart(2, "0")} / ${String(tracks.length).padStart(2, "0")}`;
  elements.releaseLink.href = release.sourceUrl || track.rights?.sourceUrl || track.youtubeUrl;
  updateRights(track);
  elements.duration.textContent = runtimeLabel;
  elements.duration.dateTime = track.durationIso;
  elements.audioFormat.textContent = (track.audio.container || track.audio.mimeType?.split("/").at(-1) || "Audio").toUpperCase();
  elements.playButton.setAttribute("aria-label", `Play ${displayDate}`);
  document.title = `${displayDate} — 4o Resonance Hour · RG Player`;
  updateMediaSession(track, release);
  if (updateHistory) updateUrl(track);
  try {
    localStorage.setItem("rg-player-current-track", track.id);
  } catch {
    // Cross-page track continuity is optional.
  }

  if (changedTrack) {
    state.pendingResumeTime = getSavedPosition(track.id);
    elements.seek.value = "0";
    elements.seek.style.setProperty("--range-fill", "0%");
    elements.elapsed.textContent = state.pendingResumeTime > 0 ? formatTime(state.pendingResumeTime) : "0:00";
    elements.audio.src = resolveTrackAudio(state.catalog, track);
    elements.audio.load();
    setStatus(state.pendingResumeTime > 0 ? `Resume ${formatTime(state.pendingResumeTime)}` : "Loading library audio");
  }
  void prepareTrackVariance(track);

  if (autoplay) {
    try {
      await startPlayback();
    } catch (error) {
      reportPlaybackError(error);
    }
  }
}

function buildTrackList() {
  const items = state.catalog.tracks.map((track, index) => {
    const release = state.releases.get(track.releaseId);
    const item = document.createElement("li");
    item.className = "track-item";
    const kind = isPodcastTrack(track) ? "podcast" : "music";
    item.dataset.kind = kind;

    const button = document.createElement("button");
    button.className = "track-select";
    button.type = "button";
    button.dataset.trackId = track.id;
    button.style.setProperty("--track-primary", release.palette.primary);
    button.style.setProperty("--track-accent", release.palette.accent);
    button.style.setProperty("--track-highlight", release.palette.highlight);
    button.setAttribute("aria-current", String(index === state.currentIndex));
    button.setAttribute("aria-label", `Play ${track.title}`);
    const label = track.shortTitle || track.title;
    const epNumStr = String(track.episodeNumber || (state.catalog.tracks.length - index)).padStart(2, "0");
    const dayPrefix = track.dateLabel ? track.dateLabel.split(",")[0] : "";
    const latestBadge = track.isLatest ? '<span class="ep-latest-pill">NEW</span>' : "";
    const savedPos = getSavedPosition(track.id);
    const resumeTag = savedPos > 0 ? `<span class="ep-resume-tag">↻ ${formatTime(savedPos)}</span>` : "";
    button.innerHTML = `
      <span class="track-thumb"><img src="${artworkPath(release)}" alt="" loading="lazy" decoding="async"></span>
      <span class="track-number">${epNumStr}</span>
      <span class="track-copy">
        <strong>${label}</strong>
        <small><span>${dayPrefix ? `${dayPrefix} · ` : ""}Ep. ${epNumStr}</span>${latestBadge}${resumeTag}</small>
      </span>
      <span class="track-duration">${formatTime(track.durationMs / 1000, true)}</span>
    `;
    button.addEventListener("click", () => {
      if (index === state.currentIndex && elements.audio.src) {
        void togglePlayback();
      } else {
        void selectTrack(index, { autoplay: true });
      }
      if (window.innerWidth <= 900) {
        document.querySelector(".player-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
    item.append(button);
    return item;
  });
  elements.trackList.replaceChildren(...items);
}

function reportPlaybackError(error) {
  if (error?.name === "AbortError") return; // User paused or switched episode mid-buffer
  const mediaError = elements.audio.error;
  if (error?.name === "NotAllowedError") setStatus("Tap play once more");
  else if (error?.name === "NotSupportedError" || mediaError?.code === 4) setStatus("This audio file could not play");
  else setStatus("Playback failed — retry");
  console.error("RG Player playback failed.", { error, mediaError });
}

async function startPlayback() {
  // Keep audio.play() in the original tap stack. Mobile Safari discards user activation
  // if anything async is awaited before native playback. On iOS/Safari, visualizer.connect()
  // returns false immediately (pure native CoreAudio — zero echo, zero pause-ringing!).
  const track = state.catalog?.tracks?.[state.currentIndex];
  const pod = isPodcastTrack(track);
  if (pod) {
    applyCleanPlaybackRate(state.varianceAmount > 0 ? state.activeSwingRate : state.podcastPace);
  }
  const playbackAttempt = elements.audio.play();
  const analysisAttempt = visualizer.connect({ isPodcast: pod }).catch((error) => {
    console.warn("Playback started without audio analysis.", error);
    return false;
  });

  await playbackAttempt;
  await analysisAttempt;
}

async function togglePlayback() {
  if (elements.audio.paused) {
    setStatus("Starting playback");
    try {
      await startPlayback();
    } catch (error) {
      reportPlaybackError(error);
    }
  } else {
    visualizer.onPause();
    elements.audio.pause();
  }
}

function seekFromControl() {
  const track = state.catalog?.tracks?.[state.currentIndex];
  const progress = Number(elements.seek.value) / 1000;
  if (Number.isFinite(elements.audio.duration) && elements.audio.duration > 0) {
    elements.audio.currentTime = progress * elements.audio.duration;
    updateTimeline();
  } else if (track?.durationMs) {
    state.pendingResumeTime = progress * (track.durationMs / 1000);
    elements.elapsed.textContent = formatTime(state.pendingResumeTime);
  }
}

function updateTimeline() {
  if (!state.isSeeking && Number.isFinite(elements.audio.duration) && elements.audio.duration > 0) {
    const progress = elements.audio.currentTime / elements.audio.duration;
    elements.seek.value = String(Math.round(progress * 1000));
    elements.seek.style.setProperty("--range-fill", `${progress * 100}%`);
  }
  elements.elapsed.textContent = formatTime(elements.audio.currentTime);
  elements.elapsed.dateTime = `PT${Math.max(0, Math.floor(elements.audio.currentTime))}S`;
  const now = Date.now();
  if (!elements.audio.paused && now - state.lastSavedPosAt > 3000) {
    state.lastSavedPosAt = now;
    const track = state.catalog?.tracks?.[state.currentIndex];
    if (track) savePosition(track.id, elements.audio.currentTime, elements.audio.duration);
  }
}

function setVolume(value) {
  const normalized = Math.max(0, Math.min(1, Number(value)));
  elements.audio.volume = normalized;
  elements.audio.muted = normalized === 0;
  if (normalized > 0) state.lastVolume = normalized;
  elements.volume.value = String(normalized);
  elements.volume.style.setProperty("--range-fill", `${normalized * 100}%`);
  elements.volumeValue.textContent = String(Math.round(normalized * 100));
  elements.muteButton.setAttribute("aria-label", normalized === 0 ? "Restore volume" : "Mute");
}

function toggleMute() {
  if (elements.audio.muted || elements.audio.volume === 0) setVolume(state.lastVolume || 0.82);
  else setVolume(0);
}

async function shareCurrentTrack() {
  const track = state.catalog.tracks[state.currentIndex];
  const release = state.releases.get(track.releaseId);
  const url = new URL(window.location.href);
  url.searchParams.set("track", track.id);
  const shareData = {
    title: `${track.title} — ${track.artist}`,
    text: `${track.title} by ${track.artist} · ${releaseDisplayName(release)} · RG Player`,
    url: url.href
  };

  try {
    if (navigator.share) {
      await navigator.share(shareData);
      return;
    }
    await navigator.clipboard.writeText(`${shareData.text} ${shareData.url}`);
    showToast("Track link copied");
  } catch (error) {
    if (error?.name !== "AbortError") showToast("Share was not available");
  }
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) await elements.stage.requestFullscreen();
    else await document.exitFullscreen();
  } catch {
    showToast("Full view is not available here");
  }
}

function bindMediaActions() {
  if (!("mediaSession" in navigator)) return;
  const actions = {
    play: () => startPlayback().catch(reportPlaybackError),
    pause: () => elements.audio.pause(),
    previoustrack: () => selectTrack(state.currentIndex - 1, { autoplay: true }),
    nexttrack: () => selectTrack(state.currentIndex + 1, { autoplay: true }),
    seekbackward: ({ seekOffset }) => skipBy(-(seekOffset || 15)),
    seekforward: ({ seekOffset }) => skipBy(seekOffset || 30),
    seekto: ({ seekTime }) => {
      if (Number.isFinite(seekTime)) elements.audio.currentTime = seekTime;
    }
  };
  Object.entries(actions).forEach(([action, handler]) => {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      // Unsupported Media Session actions are optional.
    }
  });
}

function bindEvents() {
  elements.playButton.addEventListener("click", togglePlayback);
  elements.previousButton.addEventListener("click", () => selectTrack(state.currentIndex - 1, { autoplay: !elements.audio.paused }));
  elements.nextButton.addEventListener("click", () => selectTrack(state.currentIndex + 1, { autoplay: !elements.audio.paused }));
  elements.skipBackButton?.addEventListener("click", () => skipBy(-15));
  elements.skipForwardButton?.addEventListener("click", () => skipBy(30));
  elements.shareButton.addEventListener("click", shareCurrentTrack);
  elements.fullscreenButton.addEventListener("click", toggleFullscreen);
  elements.muteButton.addEventListener("click", toggleMute);
  elements.queueButton.addEventListener("click", (event) => {
    event.stopPropagation();
    setQueueOpen(true);
  });
  elements.queueClose.addEventListener("click", () => setQueueOpen(false, { restoreFocus: true }));
  elements.queueBackdrop.addEventListener("click", () => setQueueOpen(false, { restoreFocus: true }));
  elements.intensityButtons.forEach((button) => {
    button.addEventListener("click", () => setVisualIntensity(button.dataset.intensity));
  });
  elements.filterButtons.forEach((button) => {
    button.addEventListener("click", () => setCatalogFilter(button.dataset.filter));
  });
  if (elements.varianceSlider) {
    elements.varianceSlider.addEventListener("input", (event) => setVarianceAmount(event.target.value));
  }
  elements.paceButtons.forEach((button) => {
    button.addEventListener("click", () => setPodcastPace(button.dataset.pace));
  });
  elements.visualModeButtons.forEach((button) => {
    button.addEventListener("click", () => setVisualMode(button.dataset.visualMode));
  });
  elements.visualModeClose.addEventListener("click", () => setModeMenuOpen(false, { restoreFocus: true }));
  elements.visualModeBackdrop.addEventListener("click", () => setModeMenuOpen(false, { restoreFocus: true }));
  elements.visualModeControl.addEventListener("toggle", () => {
    const expanded = elements.visualModeControl.open;
    elements.visualModeSummary.setAttribute("aria-expanded", String(expanded));
    document.body.dataset.modeMenuOpen = String(expanded);
  });
  document.addEventListener("pointerdown", (event) => {
    if (elements.visualModeControl.open && !elements.visualModeControl.contains(event.target)) {
      setModeMenuOpen(false);
    }
  });
  elements.seek.addEventListener("pointerdown", () => {
    state.isSeeking = true;
    state.wasPlayingBeforeSeek = !elements.audio.paused;
  });
  elements.seek.addEventListener("input", () => {
    const track = state.catalog?.tracks?.[state.currentIndex];
    const progress = Number(elements.seek.value) / 1000;
    elements.seek.style.setProperty("--range-fill", `${progress * 100}%`);
    const dur = Number.isFinite(elements.audio.duration) && elements.audio.duration > 0
      ? elements.audio.duration
      : ((track?.durationMs || 0) / 1000);
    if (dur > 0) elements.elapsed.textContent = formatTime(progress * dur);
  });
  elements.seek.addEventListener("change", () => {
    seekFromControl();
    state.isSeeking = false;
  });
  elements.seek.addEventListener("pointercancel", () => {
    state.isSeeking = false;
  });

  elements.volume.addEventListener("input", () => setVolume(elements.volume.value));

  elements.audio.addEventListener("loadstart", () => setStatus("Loading audio"));
  elements.audio.addEventListener("waiting", () => {
    if (!elements.audio.paused) setStatus("Buffering...");
  });
  elements.audio.addEventListener("canplay", () => {
    if (elements.audio.paused) setStatus(state.pendingResumeTime > 0 ? `Resume ${formatTime(state.pendingResumeTime)}` : "Ready to play");
  });
  elements.audio.addEventListener("playing", () => {
    document.body.dataset.playing = "true";
    visualizer.onPlay();
    setStatus("Playing");
    elements.playButton.setAttribute("aria-label", "Pause");
    const track = state.catalog?.tracks?.[state.currentIndex];
    if (isPodcastTrack(track)) {
      applyCleanPlaybackRate(state.varianceAmount > 0 ? state.activeSwingRate : state.podcastPace);
      startSwingWatch();
    }
  });
  elements.audio.addEventListener("loadedmetadata", () => {
    if (state.pendingResumeTime > 0 && Number.isFinite(elements.audio.duration)) {
      const target = Math.min(state.pendingResumeTime, Math.max(0, elements.audio.duration - 10));
      state.pendingResumeTime = 0;
      if (target > 8) {
        try { elements.audio.currentTime = target; } catch {}
        updateTimeline();
      }
    }
  });
  elements.audio.addEventListener("pause", () => {
    document.body.dataset.playing = "false";
    visualizer.onPause();
    stopSwingWatch();
    const track = state.catalog.tracks[state.currentIndex];
    if (track) savePosition(track.id, elements.audio.currentTime, elements.audio.duration);
    if (!elements.audio.ended) setStatus("Paused");
    elements.playButton.setAttribute("aria-label", `Play ${track.shortTitle || track.title}`);
  });
  elements.audio.addEventListener("timeupdate", updateTimeline);
  elements.audio.addEventListener("durationchange", () => {
    if (Number.isFinite(elements.audio.duration)) {
      elements.duration.textContent = formatTime(elements.audio.duration, elements.audio.duration % 1 !== 0);
    }
  });
  elements.audio.addEventListener("ended", () => selectTrack(state.currentIndex + 1, { autoplay: true }));
  elements.audio.addEventListener("error", () => {
    document.body.dataset.playing = "false";
    setStatus("Audio unavailable");
  });

  document.addEventListener("fullscreenchange", () => {
    const active = document.fullscreenElement === elements.stage;
    elements.fullscreenButton.setAttribute("aria-label", active ? "Leave full visualizer view" : "Enter full visualizer view");
    requestAnimationFrame(() => visualizer.resize());
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const isTyping = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLButtonElement;
    if (event.code === "Space" && !isTyping) {
      event.preventDefault();
      togglePlayback();
    } else if (event.key === "ArrowLeft" && !isTyping) {
      selectTrack(state.currentIndex - 1, { autoplay: !elements.audio.paused });
    } else if (event.key === "ArrowRight" && !isTyping) {
      selectTrack(state.currentIndex + 1, { autoplay: !elements.audio.paused });
    } else if (event.key.toLowerCase() === "m" && !isTyping) {
      toggleMute();
    } else if (event.key.toLowerCase() === "f" && !isTyping) {
      toggleFullscreen();
    } else if (event.key === "Escape" && elements.visualModeControl.open) {
      setModeMenuOpen(false, { restoreFocus: true });
    } else if (event.key === "Escape" && document.body.dataset.queueOpen === "true") {
      setQueueOpen(false, { restoreFocus: true });
    }

    if (event.key === "Tab" && elements.visualModeControl.open && window.innerWidth <= 620) {
      const focusable = [elements.visualModeClose, ...elements.visualModeButtons].filter((item) => !item.disabled);
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  window.addEventListener("resize", () => {
    document.body.dataset.queueOpen = "false";
    elements.catalogRail.removeAttribute("aria-hidden");
    elements.queueButton.setAttribute("aria-expanded", "false");
  });
}

async function initialize() {
  try {
    const response = await fetch("data/library.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`Catalog request failed: ${response.status}`);
    const rawCatalog = await response.json();
    // Centerpiece: Main Player spotlights 4o Resonance Hour episodes; lo-fi songs live cleanly in workbench.html!
    const allTracks = Array.isArray(rawCatalog.tracks) ? rawCatalog.tracks : [];
    const podcastTracks = allTracks.filter((t) => t.kind === "podcast" || t.cues);
    state.lofiCount = allTracks.filter((t) => t.kind === "lofi-intro" || (!t.kind && !t.cues)).length;
    state.catalog = { ...rawCatalog, tracks: podcastTracks.length ? podcastTracks : allTracks };
    state.releases = new Map(state.catalog.releases.map((release) => [release.id, release]));
    hydrateCatalogChrome();
    elements.catalogRights.textContent = state.catalog.rights?.defaults?.credit || "Music rights remain with their respective owner.";
    elements.archiveCredit.textContent = state.catalog.rights?.archiveCredit || "Archive and player by RG.";

    let requestedTrackId = new URL(window.location.href).searchParams.get("track");
    if (!requestedTrackId) {
      try {
        requestedTrackId = localStorage.getItem("rg-player-current-track");
      } catch {
        // The first catalog entry remains the fallback.
      }
    }
    const requestedIndex = state.catalog.tracks.findIndex((track) => track.id === requestedTrackId);
    state.currentIndex = requestedIndex >= 0 ? requestedIndex : 0;

    buildTrackList();
    bindEvents();
    bindMediaActions();
    setVolume(0.82);
    let savedIntensity = "high";
    try {
      savedIntensity = localStorage.getItem("rg-player-visual-intensity") || "high";
    } catch {
      // Keep the High default when storage is unavailable.
    }
    setVisualIntensity(savedIntensity, { persist: false });
    let savedVisualMode = "hex-field";
    try {
      savedVisualMode = localStorage.getItem("rg-player-visual-mode") || "hex-field";
    } catch {
      // Keep the Hex Field default when storage is unavailable.
    }
    setVisualMode(savedVisualMode, { persist: false });
    try {
      const savedVar = localStorage.getItem("rg-player-variance-amount");
      if (savedVar !== null) state.varianceAmount = Math.max(0, Math.min(100, Math.round(Number(savedVar))));
      // The player starts at 1.15x now. A pace saved before that became the default is cleared once, so every
      // phone starts on 1.15x; a pace picked after this is remembered the same as before.
      if (localStorage.getItem("rg-player-pace-default") !== "1.15") {
        localStorage.setItem("rg-player-pace-default", "1.15");
        localStorage.removeItem("rg-player-podcast-pace");
      }
      const savedPace = Number(localStorage.getItem("rg-player-podcast-pace"));
      if ([0.85, 1, 1.15, 1.3].includes(savedPace)) state.podcastPace = savedPace;
    } catch {}
    setCatalogFilter("all");
    updateVarianceUi();
    setQueueOpen(false);
    await selectTrack(state.currentIndex, { autoplay: false, updateHistory: requestedIndex >= 0 });

    const calibrationEnabled = new URL(window.location.href).searchParams.get("calibrate") === "1";
    if (calibrationEnabled) {
      visualizer.setTelemetryEnabled(true);
      window.__RG_PLAYER_CALIBRATION__ = Object.freeze({
        snapshot: () => visualizer.getTelemetry(),
        export: () => visualizer.exportTelemetry(),
        download: downloadCalibration,
        clear: () => visualizer.clearTelemetry()
      });
      document.documentElement.dataset.calibrating = "true";
      console.info("RG Player calibration capture is active at window.__RG_PLAYER_CALIBRATION__");
    }

    document.documentElement.dataset.ready = "true";
  } catch (error) {
    console.error(error);
    setStatus("Library catalog unavailable");
    document.documentElement.dataset.ready = "true";
    showToast("The catalog could not be loaded");
  }
}

initialize();
