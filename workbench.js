// RG Player — Lo-Fi Intro Workbench (workbench.js)
// Non-destructive browser preview (Web Audio GainNode fade-in / crossfade / fade-out) + local PowerShell ffmpeg generator.
import { resolveReleaseArtwork, resolveTrackAudio } from "./media-provider.js?v=20260901-3";

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "rg-player-workbench-v1";

const PRESETS = {
  quick: { offset: 4, len: 7, fin: 1.5, fout: 2.5, overlap: 1.5, vol: 78 },
  warm: { offset: 4, len: 12, fin: 2.5, fout: 4.5, overlap: 3.0, vol: 78 },
  drift: { offset: 8, len: 20, fin: 4.0, fout: 6.5, overlap: 4.5, vol: 72 },
};

const state = {
  catalog: null,
  releases: new Map(),
  lofiTracks: [],
  podTracks: [],
  introId: "",
  podId: "",
  outroId: "",
  offset: 4,
  len: 12,
  fin: 2.5,
  fout: 4.5,
  overlap: 3.0,
  vol: 78,
  mode: "idle", // idle | preview | solo
  startedAt: 0,
  previewTotal: 24,
  raf: 0,
  stopTimer: 0,
  podStartTimer: 0,
  ctx: null,
  introSrc: null,
  podSrc: null,
  introGain: null,
  podGain: null,
};

function fmtTime(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function showToast(msg) {
  const t = $("toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.add("is-visible");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove("is-visible"), 1800);
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      introId: state.introId, podId: state.podId, outroId: state.outroId,
      offset: state.offset, len: state.len, fin: state.fin, fout: state.fout, overlap: state.overlap, vol: state.vol,
    }));
  } catch {}
}

function loadSettings() {
  try {
    const d = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (d && typeof d === "object") {
      ["offset", "len", "fin", "fout", "overlap", "vol"].forEach((k) => {
        if (Number.isFinite(Number(d[k]))) state[k] = Number(d[k]);
      });
      if (typeof d.introId === "string") state.introId = d.introId;
      if (typeof d.podId === "string") state.podId = d.podId;
      if (typeof d.outroId === "string") state.outroId = d.outroId;
    }
  } catch {}
}

function activeIntro() {
  return state.lofiTracks.find((t) => t.id === state.introId) || state.lofiTracks[0] || null;
}
function activePod() {
  return state.podTracks.find((t) => t.id === state.podId) || state.podTracks[0] || null;
}
function activeOutro() {
  return state.lofiTracks.find((t) => t.id === state.outroId) || null;
}

function clampFades() {
  state.fin = Math.min(state.fin, Math.max(0, state.len - 0.5));
  state.fout = Math.min(state.fout, Math.max(0.5, state.len - 0.5));
  state.overlap = Math.min(state.overlap, state.len);
  state.previewTotal = Math.max(state.len + 10, state.len - state.overlap + 12);
}

function syncControls() {
  clampFades();
  $("s-offset").value = state.offset; $("o-offset").textContent = `${state.offset.toFixed(1)}s`;
  $("s-len").value = state.len; $("o-len").textContent = `${state.len.toFixed(1)}s`;
  $("s-fin").value = state.fin; $("o-fin").textContent = `${state.fin.toFixed(2)}s`;
  $("s-fout").value = state.fout; $("o-fout").textContent = `${state.fout.toFixed(2)}s`;
  $("s-overlap").value = state.overlap; $("o-overlap").textContent = `${state.overlap.toFixed(2)}s`;
  $("s-vol").value = state.vol; $("o-vol").textContent = `${Math.round(state.vol)}%`;

  const intro = activeIntro(), pod = activePod();
  const podLabel = pod ? (pod.dateLabel || pod.shortTitle || pod.title) : "Resonance Hour";
  $("wb-pair-title").textContent = `${intro ? intro.title : "Lo-Fi"} → ${podLabel}`;
  if (intro) {
    const rel = state.releases.get(intro.releaseId);
    if (rel) {
      $("wb-wash").style.setProperty("--artwork-image", `url("${resolveReleaseArtwork(state.catalog, rel)}")`);
    }
  }
  updateFfmpegCommand();
  drawEnvelope(0);
  saveSettings();
}

function renderLofiList() {
  const list = $("wb-lofi-list");
  list.innerHTML = state.lofiTracks.map((t) => {
    const rel = state.releases.get(t.releaseId);
    const art = rel ? resolveReleaseArtwork(state.catalog, rel) : "";
    const isIntro = t.id === state.introId;
    const isOutro = t.id === state.outroId;
    return `
      <div class="wb-lofi-row${isIntro ? " is-intro" : ""}" data-lofi="${t.id}">
        <img src="${art}" alt="" loading="lazy">
        <div class="wb-lofi-copy">
          <strong>${t.title}</strong>
          <small>${t.artist} · ${fmtTime((t.durationMs || 0) / 1000)}</small>
        </div>
        <div class="wb-lofi-acts">
          <button type="button" data-pick-intro="${t.id}" aria-pressed="${isIntro}">Intro</button>
          <button type="button" data-pick-outro="${t.id}" aria-pressed="${isOutro}">Outro</button>
          <button type="button" data-solo="${t.id}">▶</button>
        </div>
      </div>
    `;
  }).join("");
}

function updateFfmpegCommand() {
  const intro = activeIntro(), pod = activePod(), outro = activeOutro();
  if (!intro || !pod) return;
  const root = "C:\\rgstuff\\hosted-internet\\netlifyprojects\\music-archive\\rg-player";
  const introPath = `${root}\\${intro.audio.publicPath.replaceAll("/", "\\")}`;
  const podPath = `${root}\\${pod.audio.publicPath.replaceAll("/", "\\")}`;
  const dateTag = pod.releaseDate || "episode";
  const outPath = `${root}\\assets\\podcasts\\stitched-4o-${dateTag}.m4a`;

  const fadeOutStart = Math.max(0, state.len - state.fout).toFixed(2);
  const podDelayMs = Math.max(0, Math.round((state.len - state.overlap) * 1000));
  const bedGain = (state.vol / 100).toFixed(2);

  let cmd = "";
  if (!outro) {
    const fc = [
      `[0:a]atrim=start=${state.offset.toFixed(2)}:duration=${state.len.toFixed(2)},asetpts=PTS-STARTPTS,volume=${bedGain},afade=t=in:st=0:d=${state.fin.toFixed(2)},afade=t=out:st=${fadeOutStart}:d=${state.fout.toFixed(2)}[intro]`,
      `[1:a]adelay=${podDelayMs}|${podDelayMs}[pod]`,
      `[intro][pod]amix=inputs=2:duration=longest:normalize=0[out]`
    ].join(";");
    cmd = `C:\\ytdls\\bin\\ffmpeg.exe -y -i "${introPath}" -i "${podPath}" -filter_complex "${fc}" -map "[out]" -ac 1 -c:a aac -b:a 64k -movflags +faststart "${outPath}"`;
  } else {
    const outroPath = `${root}\\${outro.audio.publicPath.replaceAll("/", "\\")}`;
    const fc = [
      `[0:a]atrim=start=${state.offset.toFixed(2)}:duration=${state.len.toFixed(2)},asetpts=PTS-STARTPTS,volume=${bedGain},afade=t=in:st=0:d=${state.fin.toFixed(2)},afade=t=out:st=${fadeOutStart}:d=${state.fout.toFixed(2)}[intro]`,
      `[1:a]adelay=${podDelayMs}|${podDelayMs}[pod]`,
      `[intro][pod]amix=inputs=2:duration=longest:normalize=0[body]`,
      `[2:a]atrim=start=0:duration=10,asetpts=PTS-STARTPTS,volume=${bedGain},afade=t=in:st=0:d=2.5,afade=t=out:st=6:d=4[outro]`,
      `[body][outro]concat=n=2:v=0:a=1[out]`
    ].join(";");
    cmd = `C:\\ytdls\\bin\\ffmpeg.exe -y -i "${introPath}" -i "${podPath}" -i "${outroPath}" -filter_complex "${fc}" -map "[out]" -ac 1 -c:a aac -b:a 64k -movflags +faststart "${outPath}"`;
  }
  $("wb-ffmpeg-cmd").textContent = cmd;
}

// ── Envelope Visualizer Canvas ─────────────────────────────────────────────
function drawEnvelope(playheadSec = 0) {
  const cv = $("wb-env-canvas");
  if (!cv) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth || 720, h = cv.clientHeight || 170;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  }
  const g = cv.getContext("2d");
  g.save();
  g.scale(dpr, dpr);
  g.clearRect(0, 0, w, h);

  const padL = 12, padR = 12, padT = 18, padB = 26;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const total = state.previewTotal;
  const xOf = (s) => padL + (Math.max(0, Math.min(total, s)) / total) * plotW;
  const yOf = (v) => padT + (1 - Math.max(0, Math.min(1, v))) * plotH;

  // Time grid lines every 4s
  g.strokeStyle = "rgba(186, 208, 232, 0.10)";
  g.lineWidth = 1;
  g.font = "10px Consolas, monospace";
  g.fillStyle = "rgba(242, 243, 245, 0.45)";
  for (let s = 0; s <= total; s += 4) {
    const x = xOf(s);
    g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + plotH); g.stroke();
    g.fillText(`${s}s`, x + 3, h - 8);
  }

  // Overlap crossfade shading
  const podStart = Math.max(0, state.len - state.overlap);
  if (state.overlap > 0) {
    g.fillStyle = "rgba(138, 180, 248, 0.08)";
    g.fillRect(xOf(podStart), padT, xOf(state.len) - xOf(podStart), plotH);
  }

  // Intro Lo-Fi envelope curve (Gold)
  const peak = state.vol / 100;
  const fadeOutStart = Math.max(state.fin, state.len - state.fout);
  g.beginPath();
  g.moveTo(xOf(0), yOf(0));
  g.lineTo(xOf(state.fin), yOf(peak));
  g.lineTo(xOf(fadeOutStart), yOf(peak));
  g.lineTo(xOf(state.len), yOf(0));
  g.strokeStyle = "#f4d6a0";
  g.lineWidth = 2.2;
  g.stroke();
  g.lineTo(xOf(0), yOf(0));
  g.fillStyle = "rgba(244, 214, 160, 0.14)";
  g.fill();

  // Resonance Hour entry curve (Sapphire)
  g.beginPath();
  g.moveTo(xOf(podStart), yOf(0));
  g.lineTo(xOf(podStart + 0.8), yOf(0.92));
  g.lineTo(xOf(total), yOf(0.92));
  g.strokeStyle = "#8ab4f8";
  g.lineWidth = 2.2;
  g.stroke();
  g.lineTo(xOf(total), yOf(0));
  g.lineTo(xOf(podStart), yOf(0));
  g.fillStyle = "rgba(138, 180, 248, 0.12)";
  g.fill();

  // Playhead
  if (playheadSec > 0) {
    const px = xOf(playheadSec);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(px, padT - 4); g.lineTo(px, padT + plotH); g.stroke();
  }
  g.restore();
  $("wb-playhead-label").textContent = `${playheadSec.toFixed(1)}s / ${total.toFixed(1)}s preview`;
}

// ── Live Dual-Deck Web Audio Preview ───────────────────────────────────────
function ensureAudioGraph() {
  if (!state.ctx) {
    state.ctx = new (window.AudioContext || window.webkitAudioContext)();
    state.introGain = state.ctx.createGain();
    state.podGain = state.ctx.createGain();
    state.introSrc = state.ctx.createMediaElementSource($("wb-intro-audio"));
    state.podSrc = state.ctx.createMediaElementSource($("wb-pod-audio"));
    state.introSrc.connect(state.introGain).connect(state.ctx.destination);
    state.podSrc.connect(state.podGain).connect(state.ctx.destination);
  }
  if (state.ctx.state === "suspended") state.ctx.resume().catch(() => {});
}

function stopPlayback() {
  cancelAnimationFrame(state.raf);
  clearTimeout(state.stopTimer);
  clearTimeout(state.podStartTimer);
  const ia = $("wb-intro-audio"), pa = $("wb-pod-audio");
  try { ia.pause(); pa.pause(); } catch {}
  state.mode = "idle";
  $("wb-status").textContent = "READY";
  $("wb-stop-btn").disabled = true;
  drawEnvelope(0);
}

async function startTransitionPreview() {
  stopPlayback();
  const intro = activeIntro(), pod = activePod();
  if (!intro || !pod) return;
  ensureAudioGraph();

  const ia = $("wb-intro-audio"), pa = $("wb-pod-audio");
  const introUrl = resolveTrackAudio(state.catalog, intro);
  const podUrl = resolveTrackAudio(state.catalog, pod);
  if (ia.src !== introUrl) { ia.src = introUrl; ia.load(); }
  if (pa.src !== podUrl) { pa.src = podUrl; pa.load(); }

  $("wb-status").textContent = "LOADING…";
  try {
    ia.currentTime = Math.min(state.offset, Math.max(0, (intro.durationMs / 1000) - 2));
    pa.currentTime = 0;
  } catch {}

  const now = state.ctx.currentTime;
  const peak = state.vol / 100;
  const fadeOutStart = Math.max(state.fin, state.len - state.fout);
  const podDelaySec = Math.max(0, state.len - state.overlap);

  state.introGain.gain.cancelScheduledValues(now);
  state.introGain.gain.setValueAtTime(state.fin > 0 ? 0.001 : peak, now);
  if (state.fin > 0) state.introGain.gain.linearRampToValueAtTime(peak, now + state.fin);
  state.introGain.gain.setValueAtTime(peak, now + fadeOutStart);
  state.introGain.gain.linearRampToValueAtTime(0.0001, now + state.len);

  state.podGain.gain.cancelScheduledValues(now);
  state.podGain.gain.setValueAtTime(0.001, now + podDelaySec);
  state.podGain.gain.linearRampToValueAtTime(1.0, now + podDelaySec + 0.7);

  try {
    await ia.play();
  } catch (e) {
    $("wb-status").textContent = "TAP AGAIN";
    showToast("Audio playback blocked — tap Preview again");
    return;
  }

  state.mode = "preview";
  state.startedAt = performance.now();
  $("wb-status").textContent = "PREVIEWING";
  $("wb-stop-btn").disabled = false;

  state.podStartTimer = setTimeout(() => {
    if (state.mode !== "preview") return;
    pa.currentTime = 0;
    pa.play().catch(() => {});
  }, Math.round(podDelaySec * 1000));

  state.stopTimer = setTimeout(() => {
    if (state.mode === "preview") stopPlayback();
  }, Math.round(state.previewTotal * 1000));

  const tick = () => {
    if (state.mode !== "preview") return;
    const elapsed = (performance.now() - state.startedAt) / 1000;
    drawEnvelope(elapsed);
    if (elapsed < state.previewTotal) state.raf = requestAnimationFrame(tick);
  };
  state.raf = requestAnimationFrame(tick);
}

async function soloLofi(trackId) {
  stopPlayback();
  const track = state.lofiTracks.find((t) => t.id === trackId) || activeIntro();
  if (!track) return;
  ensureAudioGraph();
  const ia = $("wb-intro-audio");
  const url = resolveTrackAudio(state.catalog, track);
  if (ia.src !== url) { ia.src = url; ia.load(); }
  const now = state.ctx.currentTime;
  state.introGain.gain.cancelScheduledValues(now);
  state.introGain.gain.setValueAtTime(0.88, now);
  ia.currentTime = 0;
  try {
    await ia.play();
    state.mode = "solo";
    $("wb-status").textContent = `SOLO · ${track.title.slice(0, 14).toUpperCase()}`;
    $("wb-stop-btn").disabled = false;
  } catch {
    showToast("Could not play lo-fi track");
  }
}

async function init() {
  loadSettings();
  const res = await fetch("data/library.json", { cache: "no-store" });
  state.catalog = await res.json();
  state.releases = new Map(state.catalog.releases.map((r) => [r.id, r]));
  state.podTracks = state.catalog.tracks.filter((t) => t.kind === "podcast" || t.cues);
  state.lofiTracks = state.catalog.tracks.filter((t) => t.kind === "lofi-intro" || (!t.kind && !t.cues));

  if (!state.introId || !state.lofiTracks.some((t) => t.id === state.introId)) state.introId = state.lofiTracks[0]?.id || "";
  if (!state.podId || !state.podTracks.some((t) => t.id === state.podId)) state.podId = state.podTracks[0]?.id || "";

  $("wb-lofi-count").textContent = String(state.lofiTracks.length).padStart(2, "0");
  $("wb-pod-count").textContent = String(state.podTracks.length).padStart(2, "0");

  $("wb-episode-select").innerHTML = state.podTracks.map((t) => {
    const epTag = t.episodeNumber ? `Ep. ${String(t.episodeNumber).padStart(2, "0")} · ` : "";
    const dateTag = t.dateLabel || t.shortTitle || t.title;
    return `<option value="${t.id}"${t.id === state.podId ? " selected" : ""}>${epTag}${dateTag} (${fmtTime((t.durationMs || 0) / 1000)})</option>`;
  }).join("");
  $("wb-outro-select").innerHTML = '<option value="">None (episode ends naturally)</option>' + state.lofiTracks.map((t) =>
    `<option value="${t.id}"${t.id === state.outroId ? " selected" : ""}>${t.title} — ${t.artist}</option>`
  ).join("");

  renderLofiList();
  syncControls();

  $("wb-lofi-list").addEventListener("click", (ev) => {
    const pi = ev.target.closest("[data-pick-intro]");
    if (pi) { state.introId = pi.dataset.pickIntro; renderLofiList(); syncControls(); return; }
    const po = ev.target.closest("[data-pick-outro]");
    if (po) {
      state.outroId = state.outroId === po.dataset.pickOutro ? "" : po.dataset.pickOutro;
      $("wb-outro-select").value = state.outroId;
      renderLofiList(); syncControls(); return;
    }
    const solo = ev.target.closest("[data-solo]");
    if (solo) { void soloLofi(solo.dataset.solo); }
  });

  $("wb-episode-select").addEventListener("change", (e) => { state.podId = e.target.value; syncControls(); });
  $("wb-outro-select").addEventListener("change", (e) => { state.outroId = e.target.value; renderLofiList(); syncControls(); });

  [["s-offset", "offset"], ["s-len", "len"], ["s-fin", "fin"], ["s-fout", "fout"], ["s-overlap", "overlap"], ["s-vol", "vol"]].forEach(([id, key]) => {
    $(id).addEventListener("input", (e) => { state[key] = Number(e.target.value); syncControls(); });
  });

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = PRESETS[btn.dataset.preset];
      if (!p) return;
      Object.assign(state, p);
      document.querySelectorAll("[data-preset]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      syncControls();
    });
  });

  $("wb-preview-btn").addEventListener("click", () => { void startTransitionPreview(); });
  $("wb-stop-btn").addEventListener("click", stopPlayback);
  $("wb-solo-btn").addEventListener("click", () => { void soloLofi(state.introId); });
  $("wb-copy-cmd").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("wb-ffmpeg-cmd").textContent);
      showToast("FFmpeg stitch command copied");
    } catch { showToast("Select and copy the command box"); }
  });
  window.addEventListener("resize", () => drawEnvelope(0));
}

init();
