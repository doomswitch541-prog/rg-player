import { LiquidChromeRenderer } from "./liquid-chrome.js?v=20261222-4";

const TAU = Math.PI * 2;

export const VISUAL_OBJECT_SIGNAL_CONTRACT = Object.freeze({
  fieldHexagon: "low/mid body, restrained transient rebound, and optional melodic presence",
  spectrumRing: "mid/treble body, live spectrum contour, relative transients, and optional melodic articulation",
  chronologyDots: "sparse band-mapped relative onsets and sustained accents in repeating node order",
  outerHalo: "low-band depth with overall energy and late-track progress glow",
  paletteField: "full-palette travel accelerated by energy, band motion, flux, impact, and relative transients",
  bmtMeters: "smoothed low, mid, and high band signals",
  coverCorners: "timed accents mixed with detected loud-to-quiet contrast",
  progressArc: "playback position only"
});

function averageRange(values, start, end) {
  if (!values?.length) return 0;
  const safeStart = Math.max(0, Math.min(values.length - 1, start));
  const safeEnd = Math.max(safeStart + 1, Math.min(values.length, end));
  let total = 0;
  for (let index = safeStart; index < safeEnd; index += 1) total += values[index];
  return total / (safeEnd - safeStart) / 255;
}

function rmsRange(values, start, end) {
  if (!values?.length) return 0;
  const safeStart = Math.max(0, Math.min(values.length - 1, start));
  const safeEnd = Math.max(safeStart + 1, Math.min(values.length, end));
  let total = 0;
  for (let index = safeStart; index < safeEnd; index += 1) {
    const value = values[index] / 255;
    total += value * value;
  }
  return Math.sqrt(total / (safeEnd - safeStart));
}

function peakRange(values, start, end) {
  if (!values?.length) return 0;
  const safeStart = Math.max(0, Math.min(values.length - 1, start));
  const safeEnd = Math.max(safeStart + 1, Math.min(values.length, end));
  let peak = 0;
  for (let index = safeStart; index < safeEnd; index += 1) peak = Math.max(peak, values[index] / 255);
  return peak;
}

function bandSignal(values, start, end) {
  return averageRange(values, start, end) * 0.56
    + rmsRange(values, start, end) * 0.29
    + peakRange(values, start, end) * 0.15;
}

function spectralPeakiness(values, start, end) {
  if (!values?.length) return 0;
  const safeStart = Math.max(1, start);
  const safeEnd = Math.min(values.length - 1, end);
  let contrast = 0;
  let count = 0;
  for (let index = safeStart; index < safeEnd; index += 1) {
    const center = values[index] / 255;
    const neighbors = (values[index - 1] + values[index + 1]) / 510;
    contrast += Math.max(0, center - neighbors) * (0.35 + center * 0.65);
    count += 1;
  }
  return count ? contrast / count : 0;
}

function normalizeBand(value, floor, ceiling, curve = 0.9) {
  const normalized = Math.max(0, Math.min(1, (value - floor) / (ceiling - floor)));
  return Math.pow(normalized, curve);
}

function shapeBand(value, exponent, gain) {
  return Math.min(1, Math.pow(Math.max(0, value), exponent) * gain);
}

function followBand(current, target, attack, release) {
  return current + (target - current) * (target > current ? attack : release);
}

function hexToRgb(hex) {
  const clean = String(hex || "#ffffff").replace("#", "");
  const expanded = clean.length === 3 ? clean.split("").map((part) => part + part).join("") : clean;
  const numeric = Number.parseInt(expanded, 16);
  return {
    r: (numeric >> 16) & 255,
    g: (numeric >> 8) & 255,
    b: numeric & 255
  };
}

function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function mixHex(first, second, amount) {
  const from = hexToRgb(first);
  const to = hexToRgb(second);
  const mix = Math.max(0, Math.min(1, amount));
  const channel = (start, end) => Math.round(start + (end - start) * mix).toString(16).padStart(2, "0");
  return `#${channel(from.r, to.r)}${channel(from.g, to.g)}${channel(from.b, to.b)}`;
}

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const linear = (value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  };
  return linear(r) * 0.2126 + linear(g) * 0.7152 + linear(b) * 0.0722;
}

function colorSaturation(hex) {
  const { r, g, b } = hexToRgb(hex);
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  return high ? (high - low) / high : 0;
}

function colorAt(colors, position) {
  const safeColors = colors.length ? colors : ["#ffffff"];
  const wrapped = ((position % 1) + 1) % 1;
  const scaled = wrapped * safeColors.length;
  const index = Math.floor(scaled) % safeColors.length;
  const amount = scaled - Math.floor(scaled);
  const eased = amount * amount * (3 - 2 * amount);
  return mixHex(safeColors[index], safeColors[(index + 1) % safeColors.length], eased);
}

// 75 -> "1:15", 4450 -> "1:14:10" (the full-screen track strip)
function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

function pointOnOrbit(centerX, centerY, radiusX, radiusY, angle) {
  return {
    x: centerX + Math.cos(angle) * radiusX,
    y: centerY + Math.sin(angle) * radiusY
  };
}

function isAppleWebKit() {
  const ua = navigator.userAgent || "";
  const isIOS = /iP(hone|ad|od)/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Android/i.test(ua);
  return isIOS || isSafari;
}

export class ArtworkVisualizer {
  constructor({ canvas, liquidCanvas, liquidFallbackCanvas, audio, stage, meters }) {
    this.canvas = canvas;
    this.audio = audio;
    this.stage = stage;
    this.context = canvas.getContext("2d", { alpha: true });
    this.meters = meters;
    this.palette = {
      background: "#08090b",
      surface: "#18181d",
      primary: "#42362a",
      secondary: "#7e96d2",
      accent: "#967e66",
      highlight: "#d7d0c8",
      colors: ["#08090b", "#18181d", "#2a2a42", "#42362a", "#967e66", "#7e96d2", "#d7d0c8"]
    };
    this.trackIndex = 0;
    this.trackCount = 7;
    this.trackId = null;
    this.bass = 0;
    this.mids = 0;
    this.treble = 0;
    this.visualBass = 0;
    this.visualMids = 0;
    this.visualTreble = 0;
    this.rawEnergy = 0;
    this.intensity = 1.72;
    this.mode = "hex-field";
    this.audioEnergy = 0;
    this.audioFlux = 0;
    this.bandMotion = 0;
    this.previousTargetEnergy = 0;
    this.previousBandTargets = [0, 0, 0];
    this.bandBaselines = [0, 0, 0];
    this.bandBaselinesReady = false;
    this.bandFloors = [0, 0, 0];
    this.bandCeilings = [0.18, 0.18, 0.18];
    this.bandRangesReady = false;
    this.bandImpacts = [0, 0, 0];
    this.impactEnergy = 0;
    this.eventRangeReady = false;
    this.fluxFloor = 0;
    this.fluxCeiling = 0.02;
    this.impactFloor = 0;
    this.impactCeiling = 0.012;
    this.relativeFlux = 0;
    this.relativeImpact = 0;
    this.transientDrive = 0;
    this.previousMelodyTarget = 0;
    this.melodyFloor = 0;
    this.melodyCeiling = 0.18;
    this.melodyRangeReady = false;
    this.melodyBand = 0;
    this.tonalContour = 0;
    this.melodyPresence = 0;
    this.melodyMotion = 0;
    this.fastEnergy = 0;
    this.slowEnergy = 0;
    this.palettePhase = 0;
    this.paletteTravel = 0;
    this.paletteVelocity = 0;
    this.paletteMonochrome = 0;
    this.signalColors = [];
    this.fieldScale = 1.36;
    this.isPlaying = false;
    this.cornerSweep = null;
    this.cornerSweepCount = 0;
    this.cornerDropCount = 0;
    this.cornerAccentCount = 0;
    this.cornerVariants = ["turn", "trace", "opposing"];
    this.lastCornerSweepAt = -Infinity;
    this.nextCornerSweepAt = performance.now() + 6800;
    this.lastAudioFrame = performance.now();
    this.randomState = 0x51f15e;
    this.nodePulseOrder = [];
    this.nodePulseCursor = 0;
    this.nodePulses = [];
    this.nodePulseCount = 0;
    this.nodePulseSeenMask = 0;
    this.nextNodePulseAt = 0;
    this.lastNodePulseAt = -Infinity;
    this.frame = 0;
    this.targetBands = [0, 0, 0];
    this.positiveBandDeltas = [0, 0, 0];
    this.dropContrast = 0;
    this.telemetryEnabled = false;
    this.telemetryFrames = [];
    this.telemetryEvents = [];
    this.lastTelemetrySampleAt = -Infinity;
    this.audioContext = null;
    this.analyser = null;
    this.source = null;
    this.outputGain = null;
    this.suspendTimer = null;
    this.nativeAudioMode = isAppleWebKit();
    this.useNativeForTrack = false;
    this.cues = null;
    this.frequencyData = new Uint8Array(256);
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.liquidRenderer = new LiquidChromeRenderer({
      webglCanvas: liquidCanvas,
      fallbackCanvas: liquidFallbackCanvas,
      stage,
      reducedMotion: this.reducedMotion
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(stage);
    this.resize();
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);
  }

  setCues(cues) {
    this.cues = Array.isArray(cues) && cues.length ? cues : null;
  }

  async connect({ isPodcast = false } = {}) {
    // Keep podcasts (dynamic playbackRate + preservesPitch) and all Apple WebKit/iOS playback
    // on 100% pure native browser audio — zero MediaElementAudioSourceNode hijack, zero echo,
    // zero stale buffer ringing on Pause, full iOS lock-screen/AirPods support, and immune to
    // WebAudio AudioSink errors! Visuals run smoothly from the audio clock + real episode cues.
    if (this.nativeAudioMode || isPodcast) {
      this.useNativeForTrack = true;
      return false;
    }
    this.useNativeForTrack = false;

    window.clearTimeout(this.suspendTimer);
    this.suspendTimer = null;

    if (!this.audioContext) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      const audioContext = new AudioContext();

      try {
        if (audioContext.state === "suspended") await audioContext.resume();
        const source = audioContext.createMediaElementSource(this.audio);
        const analyser = audioContext.createAnalyser();
        const outputGain = audioContext.createGain();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.58;
        analyser.minDecibels = -100;
        analyser.maxDecibels = -6;
        outputGain.gain.setValueAtTime(1, audioContext.currentTime);
        source.connect(analyser);
        analyser.connect(outputGain);
        outputGain.connect(audioContext.destination);

        this.audioContext = audioContext;
        this.source = source;
        this.analyser = analyser;
        this.outputGain = outputGain;
        this.frequencyData = new Uint8Array(analyser.frequencyBinCount);
      } catch (error) {
        await audioContext.close().catch(() => {});
        throw error;
      }
    }

    if (this.audioContext.state === "suspended") await this.audioContext.resume();
    this.onPlay();
    return true;
  }

  onPlay() {
    window.clearTimeout(this.suspendTimer);
    this.suspendTimer = null;
    if (!this.audioContext || !this.outputGain) return;
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().catch(() => {});
    }
    const now = this.audioContext.currentTime;
    try {
      this.outputGain.gain.cancelScheduledValues(now);
      this.outputGain.gain.setTargetAtTime(1, now, 0.012);
    } catch {}
  }

  onPause() {
    window.clearTimeout(this.suspendTimer);
    this.suspendTimer = null;
    if (!this.audioContext || !this.outputGain) return;
    const now = this.audioContext.currentTime;
    try {
      this.outputGain.gain.cancelScheduledValues(now);
      this.outputGain.gain.setTargetAtTime(0, now, 0.01);
    } catch {}
    this.suspendTimer = window.setTimeout(() => {
      if (this.audio.paused && this.audioContext && this.audioContext.state === "running") {
        this.audioContext.suspend().catch(() => {});
      }
    }, 60);
  }

  setPalette(palette) {
    this.palette = { ...this.palette, ...palette };
    const colors = this.getPaletteColors();
    const averageSaturation = colors.reduce((total, color) => total + colorSaturation(color), 0) / Math.max(1, colors.length);
    this.paletteMonochrome = Math.max(0, Math.min(1, (0.34 - averageSaturation) / 0.34));
    this.signalColors = this.createSignalColors(colors);
    this.stage.dataset.paletteMonochrome = this.paletteMonochrome.toFixed(3);
    this.liquidRenderer.setPalette(this.palette);
  }

  setArtwork(url) {
    this.liquidRenderer.setArtwork(url);
  }

  setTrack(index, count = 7, trackId = null) {
    this.trackIndex = index;
    this.trackCount = count;
    this.trackId = trackId;
    this.bandBaselinesReady = false;
    this.bandRangesReady = false;
    this.bandImpacts = [0, 0, 0];
    this.impactEnergy = 0;
    this.eventRangeReady = false;
    this.fluxFloor = 0;
    this.fluxCeiling = 0.02;
    this.impactFloor = 0;
    this.impactCeiling = 0.012;
    this.relativeFlux = 0;
    this.relativeImpact = 0;
    this.transientDrive = 0;
    this.previousMelodyTarget = 0;
    this.melodyFloor = 0;
    this.melodyCeiling = 0.18;
    this.melodyRangeReady = false;
    this.melodyBand = 0;
    this.tonalContour = 0;
    this.melodyPresence = 0;
    this.melodyMotion = 0;
    if (this.nodePulseOrder.length !== count) this.resetNodePulseOrder();
  }

  setIntensity(value) {
    this.intensity = Math.max(0.8, Math.min(2, Number(value) || 1));
  }

  setMode(mode) {
    this.mode = ["hex-field", "liquid-chrome"].includes(mode) ? mode : "hex-field";
    this.stage.dataset.visualMode = this.mode;
    this.liquidRenderer.setActive(this.mode === "liquid-chrome");
  }

  setTelemetryEnabled(enabled) {
    this.telemetryEnabled = Boolean(enabled);
  }

  clearTelemetry() {
    this.telemetryFrames = [];
    this.telemetryEvents = [];
    this.lastTelemetrySampleAt = -Infinity;
  }

  recordTelemetryEvent(event) {
    if (!this.telemetryEnabled) return;
    this.telemetryEvents.push({
      audioTime: Number((this.audio.currentTime || 0).toFixed(3)),
      trackId: this.trackId,
      ...event
    });
    if (this.telemetryEvents.length > 4000) this.telemetryEvents.shift();
  }

  getTelemetry() {
    const activeNodePulses = this.nodePulses.reduce((active, pulse, index) => {
      if (pulse) active.push({ index, band: ["low", "mid", "high"][index % 3], strength: Number(pulse.strength.toFixed(4)) });
      return active;
    }, []);

    const melodyMix = this.mode === "liquid-chrome" ? 0.18 : 0.06;
    const ringArticulation = Math.min(1,
      this.visualMids * 0.45
      + this.visualTreble * 0.23
      + this.transientDrive * 0.22
      + this.melodyPresence * melodyMix
    );
    const haloDepth = Math.min(1, this.visualBass * 0.72 + this.audioEnergy * 0.28);
    const vertexTexture = Math.min(1,
      (Math.max(this.visualBass, this.visualMids, this.visualTreble)
        - Math.min(this.visualBass, this.visualMids, this.visualTreble)) * 0.7
      + this.transientDrive * 0.3
    );

    return {
      schemaVersion: 2,
      trackId: this.trackId,
      visualMode: this.mode,
      audioTime: Number((this.audio.currentTime || 0).toFixed(3)),
      playing: this.isPlaying,
      inputs: {
        targetBands: this.targetBands.map((value) => Number(value.toFixed(4))),
        positiveBandDeltas: this.positiveBandDeltas.map((value) => Number(value.toFixed(4))),
        bandMotion: Number(this.bandMotion.toFixed(4)),
        flux: Number(this.audioFlux.toFixed(4)),
        impact: Number(this.impactEnergy.toFixed(4)),
        relativeFlux: Number(this.relativeFlux.toFixed(4)),
        relativeImpact: Number(this.relativeImpact.toFixed(4)),
        transientDrive: Number(this.transientDrive.toFixed(4)),
        melodyBand: Number(this.melodyBand.toFixed(4)),
        tonalContour: Number(this.tonalContour.toFixed(4)),
        melodyPresence: Number(this.melodyPresence.toFixed(4)),
        melodyMotion: Number(this.melodyMotion.toFixed(4)),
        dropContrast: Number(this.dropContrast.toFixed(4))
      },
      outputs: {
        bands: [this.visualBass, this.visualMids, this.visualTreble].map((value) => Number(value.toFixed(4))),
        energy: Number(this.audioEnergy.toFixed(4)),
        fieldScale: Number(this.fieldScale.toFixed(4)),
        ringArticulation: Number(ringArticulation.toFixed(4)),
        haloDepth: Number(haloDepth.toFixed(4)),
        vertexTexture: Number(vertexTexture.toFixed(4)),
        palettePhase: Number(this.palettePhase.toFixed(4)),
        paletteVelocity: Number(this.paletteVelocity.toFixed(4)),
        activeNodePulses,
        corner: this.cornerSweep ? {
          reason: this.cornerSweep.reason,
          variant: this.cornerSweep.variant,
          strength: Number(this.cornerSweep.strength.toFixed(4))
        } : null
      }
    };
  }

  captureTelemetry(time) {
    if (!this.telemetryEnabled || !this.isPlaying || time - this.lastTelemetrySampleAt < 100) return;
    this.lastTelemetrySampleAt = time;
    this.telemetryFrames.push(this.getTelemetry());
    if (this.telemetryFrames.length > 18000) this.telemetryFrames.shift();
  }

  exportTelemetry() {
    return {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      objectSignalContract: VISUAL_OBJECT_SIGNAL_CONTRACT,
      frames: [...this.telemetryFrames],
      events: [...this.telemetryEvents]
    };
  }

  getPaletteColors() {
    const colors = Array.isArray(this.palette.colors)
      ? this.palette.colors.filter((color) => /^#[0-9a-f]{3,8}$/i.test(String(color)))
      : [];
    return colors.length >= 3
      ? colors
      : [this.palette.background, this.palette.surface, this.palette.primary, this.palette.secondary, this.palette.accent, this.palette.highlight];
  }

  createSignalColors(colors = this.getPaletteColors()) {
    const backgroundLuminance = relativeLuminance(this.palette.background);
    const highlight = relativeLuminance(this.palette.highlight) > relativeLuminance(this.palette.secondary)
      ? this.palette.highlight
      : this.palette.secondary;
    const minimumDistance = 0.1 + this.paletteMonochrome * 0.12;

    return colors.map((color) => {
      if (Math.abs(relativeLuminance(color) - backgroundLuminance) >= minimumDistance) return color;
      let visible = color;
      for (let amount = 0.16; amount <= 0.76; amount += 0.12) {
        visible = mixHex(color, highlight, amount);
        if (Math.abs(relativeLuminance(visible) - backgroundLuminance) >= minimumDistance) break;
      }
      return visible;
    });
  }

  getSignalColors() {
    return this.signalColors.length ? this.signalColors : this.createSignalColors();
  }

  nextRandom() {
    this.randomState = (Math.imul(this.randomState, 1664525) + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  }

  resetNodePulseOrder() {
    this.nodePulseOrder = Array.from({ length: this.trackCount }, (_, index) => index);
    for (let index = this.nodePulseOrder.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(this.nextRandom() * (index + 1));
      [this.nodePulseOrder[index], this.nodePulseOrder[swapIndex]] = [this.nodePulseOrder[swapIndex], this.nodePulseOrder[index]];
    }
    this.nodePulseCursor = 0;
    this.nodePulses = Array.from({ length: this.trackCount }, () => null);
  }

  triggerNodePulse(time, reason) {
    if (this.nodePulseOrder.length !== this.trackCount || this.nodePulseCursor >= this.nodePulseOrder.length) {
      this.resetNodePulseOrder();
    }
    const index = this.nodePulseOrder[this.nodePulseCursor];
    this.nodePulseCursor += 1;
    const band = index % 3;
    const bandEnergy = [this.visualBass, this.visualMids, this.visualTreble][band];
    const bandOffset = [0.02, 0.36, 0.69][band];
    this.nodePulses[index] = {
      startedAt: time,
      duration: 480 + bandEnergy * 420 + this.nextRandom() * 240,
      strength: 0.48 + Math.min(1, bandEnergy) * 0.64 + this.audioFlux * 0.9 + this.transientDrive * 0.18,
      colorPosition: this.palettePhase + bandOffset + (this.nextRandom() - 0.5) * 0.08
    };
    this.nodePulseCount += 1;
    this.nodePulseSeenMask |= 1 << index;
    this.stage.dataset.nodePulseCount = String(this.nodePulseCount);
    this.stage.dataset.nodePulseSeen = String(this.nodePulseSeenMask);
    this.lastNodePulseAt = time;
    this.recordTelemetryEvent({
      type: "chronology-dot",
      reason,
      nodeIndex: index,
      band: ["low", "mid", "high"][band],
      bandEnergy: Number(bandEnergy.toFixed(4)),
      strength: Number(this.nodePulses[index].strength.toFixed(4)),
      flux: Number(this.audioFlux.toFixed(4)),
      transientDrive: Number(this.transientDrive.toFixed(4))
    });
    const interval = 1750 + this.nextRandom() * 1250 - this.audioEnergy * 720;
    this.nextNodePulseAt = time + Math.max(820, interval);
  }

  updateNodePulses(time) {
    const playing = !this.audio.paused && !this.audio.ended;
    if (!playing) return;
    if (!this.nodePulseOrder.length) this.resetNodePulseOrder();
    if (!this.nextNodePulseAt) this.nextNodePulseAt = time + 420;
    const absoluteOnset = this.audioFlux > 0.032 && time - this.lastNodePulseAt > 760;
    const relativeOnset = this.transientDrive > 0.78
      && (this.relativeFlux > 0.7 || this.relativeImpact > 0.7)
      && this.audioFlux > 0.009
      && time - this.lastNodePulseAt > 1500;
    const onset = absoluteOnset || relativeOnset;
    const sustainedAccent = time >= this.nextNodePulseAt
      && this.audioEnergy > 0.14
      && (this.bandMotion > 0.006 || this.audioFlux > 0.012);
    if (onset || sustainedAccent) this.triggerNodePulse(time, relativeOnset ? "relative-onset" : onset ? "onset" : "sustained-accent");
  }

  resize() {
    const bounds = this.stage.getBoundingClientRect();
    // Sharpness. The stage used to stop at 2x; phones are 2.6x to 3x. `sharpCap` starts at 2 and is raised by
    // paceSharpness() while frames stay clean. A pixel budget keeps a full-screen stage light, and the result is
    // never lower than the old 2x rule.
    const device = window.devicePixelRatio || 1;
    const budget = Math.sqrt(4200000 / Math.max(1, bounds.width * bounds.height));
    const ratio = Math.max(Math.min(device, 2), Math.min(device, this.sharpCap || 2, budget));
    const width = Math.max(1, Math.round(bounds.width * ratio));
    const height = Math.max(1, Math.round(bounds.height * ratio));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.canvas.style.width = `${bounds.width}px`;
      this.canvas.style.height = `${bounds.height}px`;
    }
    this.pixelRatio = ratio;
    this.stage.dataset.sharpness = ratio.toFixed(2);
    if (this.dockTrackLine) this.dockTrackLine();
    this.width = bounds.width;
    this.height = bounds.height;
    this.liquidRenderer.resize(bounds.width, bounds.height, ratio);
  }

  triggerCornerSweep(time, reason, strength) {
    const safeStrength = Math.max(0.45, Math.min(1, strength));
    const variant = this.cornerVariants[this.cornerSweepCount % this.cornerVariants.length];
    this.cornerSweep = {
      startedAt: time,
      duration: 1320 - safeStrength * 220,
      strength: safeStrength,
      reason,
      variant
    };
    this.cornerSweepCount += 1;
    if (reason === "drop") this.cornerDropCount += 1;
    else this.cornerAccentCount += 1;
    this.lastCornerSweepAt = time;
    this.nextCornerSweepAt = time + 11000 + this.nextRandom() * 6500;
    this.stage.dataset.cornerSweepCount = String(this.cornerSweepCount);
    this.stage.dataset.cornerDropCount = String(this.cornerDropCount);
    this.stage.dataset.cornerAccentCount = String(this.cornerAccentCount);
    this.stage.dataset.cornerSweepReason = reason;
    this.stage.dataset.cornerVariant = variant;
    this.recordTelemetryEvent({
      type: "cover-corner",
      reason,
      variant,
      strength: Number(safeStrength.toFixed(4)),
      dropContrast: Number(this.dropContrast.toFixed(4))
    });
  }

  updateCornerSweep(time) {
    let rotation = 0;
    let flare = 0;
    let trace = 0;
    let opposing = 0;

    if (this.cornerSweep) {
      const progress = (time - this.cornerSweep.startedAt) / this.cornerSweep.duration;
      if (progress >= 1) {
        this.cornerSweep = null;
        this.stage.dataset.cornerSweepReason = "idle";
        this.stage.dataset.cornerVariant = "idle";
      } else if (progress >= 0) {
        const eased = 1 - Math.pow(1 - progress, 3);
        flare = Math.pow(Math.sin(progress * Math.PI), 1.35) * this.cornerSweep.strength;
        if (this.cornerSweep.variant === "turn") rotation = this.reducedMotion ? 0 : eased * 360;
        else if (this.cornerSweep.variant === "trace") trace = eased;
        else opposing = Math.sin(progress * Math.PI) * this.cornerSweep.strength;
      }
    }

    this.stage.style.setProperty("--corner-turn", `${rotation.toFixed(2)}deg`);
    this.stage.style.setProperty("--corner-flare", flare.toFixed(3));
    this.stage.style.setProperty("--corner-grow", `${(flare * 7 + opposing * 5).toFixed(2)}px`);
    this.stage.style.setProperty("--corner-glow", `${(flare * 9).toFixed(2)}px`);
    this.stage.style.setProperty("--corner-scale", (1 + flare * 0.018).toFixed(4));
    this.stage.style.setProperty("--corner-opacity", (0.82 + flare * 0.18).toFixed(3));
    this.stage.style.setProperty("--corner-width", `${(1.6 + flare * 1.35).toFixed(2)}px`);
    this.stage.style.setProperty("--corner-trace", trace.toFixed(4));
    this.stage.style.setProperty("--corner-opposing", opposing.toFixed(4));
    this.stage.style.setProperty("--corner-shift", `${(opposing * 4).toFixed(2)}px`);
    this.stage.style.setProperty("--corner-color", colorAt(this.getSignalColors(), this.palettePhase + 0.64));
  }

  readAudio(time) {
    const playing = !this.audio.paused && !this.audio.ended;
    this.isPlaying = playing;
    let targetBass = 0;
    let targetMids = 0;
    let targetTreble = 0;
    let targetMelody = 0;
    let targetTonalContour = 0;

    if (playing && this.analyser && !this.useNativeForTrack && this.frequencyData) {
      this.analyser.getByteFrequencyData(this.frequencyData);
      const intensityGain = 1 + Math.max(0, this.intensity - 1) * 0.08;
      targetBass = Math.min(1, normalizeBand(bandSignal(this.frequencyData, 1, 6), 0.28, 0.98, 1.1) * intensityGain);
      targetMids = Math.min(1, normalizeBand(bandSignal(this.frequencyData, 6, 31), 0.16, 0.88, 1.08) * intensityGain);
      targetTreble = Math.min(1, normalizeBand(bandSignal(this.frequencyData, 31, 106), 0.07, 0.78, 1.02) * intensityGain);
      targetMelody = normalizeBand(bandSignal(this.frequencyData, 6, 42), 0.14, 0.88, 1.06);
      targetTonalContour = spectralPeakiness(this.frequencyData, 6, 42);
    } else if (playing) {
      // Pure native audio mode (all podcasts & all iOS/Safari): drive live visual geometry smoothly
      // from audio.currentTime + real sentence cues without hijacking the audio pipeline!
      const t = this.audio.currentTime || (time / 1000);
      const rate = this.audio.playbackRate || 1;
      let cuePulse = 0;
      if (this.cues?.length) {
        let lo = 0, hi = this.cues.length - 1, idx = 0;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (this.cues[mid] <= t) { idx = mid; lo = mid + 1; } else hi = mid - 1;
        }
        const sinceCue = Math.max(0, t - this.cues[idx]);
        if (sinceCue < 1.2) cuePulse = Math.exp(-sinceCue * 2.4) * 0.32;
      }
      const syllable = 0.5 + 0.5 * Math.sin(t * 7.4 * rate + Math.sin(t * 1.9) * 1.6);
      const phrase = 0.45 + 0.55 * Math.sin(t * 1.35 + 0.8) * Math.cos(t * 0.47);
      const accent = Math.pow(Math.max(0, Math.sin(t * 3.1 * rate + 1.2)), 3);
      const intensityGain = 0.82 + Math.max(0, this.intensity - 1) * 0.22;
      targetBass = Math.min(1, (0.22 + phrase * 0.34 + accent * 0.24 + cuePulse) * intensityGain);
      targetMids = Math.min(1, (0.28 + syllable * 0.38 + accent * 0.2 + cuePulse * 0.8) * intensityGain);
      targetTreble = Math.min(1, (0.16 + Math.abs(Math.sin(t * 11.2 * rate)) * 0.3 + accent * 0.22 + cuePulse * 0.6) * intensityGain);
      targetMelody = Math.min(1, (targetMids * 0.65 + targetBass * 0.35));
      targetTonalContour = 0.08 + accent * 0.14 + cuePulse * 0.2;
      if (this.frequencyData) {
        for (let i = 0; i < this.frequencyData.length; i += 1) {
          const norm = i / this.frequencyData.length;
          const env = norm < 0.08 ? targetBass : norm < 0.35 ? targetMids : targetTreble;
          const wave = 0.55 + 0.45 * Math.sin(t * (5 + i * 0.17) + i * 0.42);
          this.frequencyData[i] = Math.max(0, Math.min(255, Math.round(env * wave * 210)));
        }
      }
    } else if (this.frequencyData) {
      this.frequencyData.fill(0);
    }

    if (playing && !this.melodyRangeReady && targetMelody > 0.02) {
      this.melodyFloor = Math.max(0, targetMelody - 0.08);
      this.melodyCeiling = Math.min(1, targetMelody + 0.12);
      this.previousMelodyTarget = targetMelody;
      this.melodyRangeReady = true;
    }
    if (playing && this.melodyRangeReady) {
      this.melodyFloor += (targetMelody - this.melodyFloor) * (targetMelody < this.melodyFloor ? 0.1 : 0.0014);
      this.melodyCeiling += (targetMelody - this.melodyCeiling) * (targetMelody > this.melodyCeiling ? 0.075 : 0.0024);
    }
    const relativeMelody = playing
      ? Math.max(0, Math.min(1, (targetMelody - this.melodyFloor) / Math.max(0.12, this.melodyCeiling - this.melodyFloor)))
      : 0;
    const melodyDelta = targetMelody - this.previousMelodyTarget;
    this.previousMelodyTarget = targetMelody;
    this.melodyBand = followBand(this.melodyBand, targetMelody, 0.24, 0.09);
    this.tonalContour = followBand(this.tonalContour, targetTonalContour, 0.24, 0.09);
    this.melodyMotion = followBand(this.melodyMotion, playing ? Math.abs(melodyDelta) : 0, 0.4, 0.1);
    const targetMelodyPresence = playing
      ? Math.max(0, Math.min(1, targetMelody * 0.44 + relativeMelody * 0.38 + targetTonalContour * 1.8))
      : 0;
    this.melodyPresence = followBand(this.melodyPresence, targetMelodyPresence, 0.22, 0.075);

    const targets = [targetBass, targetMids, targetTreble];
    this.targetBands = [...targets];
    const targetEnergy = targetBass * 0.46 + targetMids * 0.34 + targetTreble * 0.2;
    let bandDeltas = targets.map((target, index) => target - this.previousBandTargets[index]);
    if (playing && !this.bandRangesReady && targetEnergy > 0.02) {
      this.bandFloors = targets.map((target) => Math.max(0, target - 0.08));
      this.bandCeilings = targets.map((target) => Math.min(1, target + 0.12));
      this.previousBandTargets = [...targets];
      this.previousTargetEnergy = targetEnergy;
      this.bandRangesReady = true;
      bandDeltas = [0, 0, 0];
    }
    const positiveBands = bandDeltas.map((delta) => Math.max(0, delta));
    this.positiveBandDeltas = [...positiveBands];
    const positiveBandFlux = positiveBands[0] * 0.46
      + positiveBands[1] * 0.34
      + positiveBands[2] * 0.2;
    const targetFlux = Math.max(0, targetEnergy - this.previousTargetEnergy) + positiveBandFlux * 0.72;
    this.bandMotion = Math.abs(bandDeltas[0]) * 0.46
      + Math.abs(bandDeltas[1]) * 0.34
      + Math.abs(bandDeltas[2]) * 0.2;
    this.previousTargetEnergy = targetEnergy;
    this.previousBandTargets = [...targets];
    this.audioFlux += (targetFlux - this.audioFlux) * 0.44;
    this.fastEnergy += (targetEnergy - this.fastEnergy) * 0.32;
    this.slowEnergy += (targetEnergy - this.slowEnergy) * 0.028;
    this.bandImpacts = this.bandImpacts.map((impact, index) => followBand(impact, positiveBands[index], 0.52, 0.11));
    this.impactEnergy = this.bandImpacts[0] * 0.5 + this.bandImpacts[1] * 0.34 + this.bandImpacts[2] * 0.16;

    let transientTarget = 0;
    if (playing) {
      if (!this.eventRangeReady && targetEnergy > 0.02) {
        this.fluxFloor = Math.max(0, this.audioFlux - 0.004);
        this.fluxCeiling = Math.max(0.012, this.audioFlux + 0.012);
        this.impactFloor = Math.max(0, this.impactEnergy - 0.003);
        this.impactCeiling = Math.max(0.008, this.impactEnergy + 0.008);
        this.eventRangeReady = true;
      }
      if (this.eventRangeReady) {
        this.fluxFloor += (this.audioFlux - this.fluxFloor) * (this.audioFlux < this.fluxFloor ? 0.08 : 0.0012);
        this.fluxCeiling += (this.audioFlux - this.fluxCeiling) * (this.audioFlux > this.fluxCeiling ? 0.065 : 0.0018);
        this.impactFloor += (this.impactEnergy - this.impactFloor) * (this.impactEnergy < this.impactFloor ? 0.085 : 0.0012);
        this.impactCeiling += (this.impactEnergy - this.impactCeiling) * (this.impactEnergy > this.impactCeiling ? 0.07 : 0.0018);
        this.relativeFlux = Math.max(0, Math.min(1,
          (this.audioFlux - this.fluxFloor) / Math.max(0.008, this.fluxCeiling - this.fluxFloor)
        ));
        this.relativeImpact = Math.max(0, Math.min(1,
          (this.impactEnergy - this.impactFloor) / Math.max(0.005, this.impactCeiling - this.impactFloor)
        ));
      }
      transientTarget = Math.max(0, Math.min(1,
        this.relativeFlux * 0.56
        + this.relativeImpact * 0.34
        + Math.max(0, Math.min(1, this.bandMotion / 0.035)) * 0.1
      ));
    } else {
      this.relativeFlux = 0;
      this.relativeImpact = 0;
    }
    this.transientDrive = followBand(this.transientDrive, transientTarget, 0.48, 0.12);

    let responsiveBass = 0;
    let responsiveMids = 0;
    let responsiveTreble = 0;
    if (playing) {
      if (!this.bandBaselinesReady && targetEnergy > 0.02) {
        this.bandBaselines = [...targets];
        this.bandBaselinesReady = true;
      }
      this.bandFloors = this.bandFloors.map((floor, index) => floor + (targets[index] - floor) * (targets[index] < floor ? 0.11 : 0.0016));
      this.bandCeilings = this.bandCeilings.map((ceiling, index) => ceiling + (targets[index] - ceiling) * (targets[index] > ceiling ? 0.085 : 0.0028));
      const relativeBands = targets.map((target, index) => Math.max(0, Math.min(1,
        (target - this.bandFloors[index]) / Math.max(0.14, this.bandCeilings[index] - this.bandFloors[index])
      )));
      responsiveBass = Math.min(1,
        targetBass * 0.54
        + relativeBands[0] * 0.26
        + Math.max(0, targetBass - this.bandBaselines[0]) * 1.18
        + positiveBands[0] * 1.65
      );
      responsiveMids = Math.min(1,
        targetMids * 0.52
        + relativeBands[1] * 0.27
        + Math.max(0, targetMids - this.bandBaselines[1]) * 1.12
        + positiveBands[1] * 1.5
      );
      responsiveTreble = Math.min(1,
        targetTreble * 0.5
        + relativeBands[2] * 0.26
        + Math.max(0, targetTreble - this.bandBaselines[2]) * 1.02
        + positiveBands[2] * 1.3
      );
      this.bandBaselines = [
        followBand(this.bandBaselines[0], targetBass, 0.012, 0.02),
        followBand(this.bandBaselines[1], targetMids, 0.012, 0.02),
        followBand(this.bandBaselines[2], targetTreble, 0.014, 0.024)
      ];
    }
    this.bass = followBand(this.bass, responsiveBass, 0.36, 0.13);
    this.mids = followBand(this.mids, responsiveMids, 0.34, 0.145);
    this.treble = followBand(this.treble, responsiveTreble, 0.42, 0.18);

    const rawBass = Math.min(1, this.bass);
    const rawMids = Math.min(1, this.mids);
    const rawTreble = Math.min(1, this.treble);
    const visualBass = shapeBand(rawBass, 0.9, 1);
    const visualMids = shapeBand(rawMids, 0.88, 1);
    const visualTreble = shapeBand(rawTreble, 0.86, 1);
    this.visualBass = visualBass;
    this.visualMids = visualMids;
    this.visualTreble = visualTreble;
    this.rawEnergy = rawBass * 0.46 + rawMids * 0.34 + rawTreble * 0.2;
    this.audioEnergy = visualBass * 0.46 + visualMids * 0.34 + visualTreble * 0.2;
    const elapsed = Math.min(0.08, Math.max(0, (time - this.lastAudioFrame) / 1000));
    this.lastAudioFrame = time;
    const dropContrast = this.slowEnergy > 0.035
      ? Math.max(0, (this.slowEnergy - this.fastEnergy) / this.slowEnergy)
      : 0;
    this.dropContrast = dropContrast;
    const dropReady = playing
      && dropContrast > 0.085
      && time - this.lastCornerSweepAt > 5200;
    const accentReady = playing
      && time >= this.nextCornerSweepAt
      && (this.audioFlux > 0.006 || this.audioEnergy > 0.13);
    if (dropReady) this.triggerCornerSweep(time, "drop", 0.58 + dropContrast * 0.7);
    else if (accentReady) this.triggerCornerSweep(time, "accent", 0.58 + this.audioEnergy * 0.45);
    const targetPaletteVelocity = playing
      ? 0.008 + this.rawEnergy * 0.05 + this.bandMotion * 2.35 + this.audioFlux * 2.6 + this.impactEnergy * 3.4
        + Math.max(0, this.transientDrive - 0.5) * 0.025
        + (this.mode === "liquid-chrome" ? this.melodyMotion * 0.16 + this.melodyPresence * 0.004 : 0)
      : 0.006;
    this.paletteVelocity = followBand(this.paletteVelocity, targetPaletteVelocity, 0.34, 0.075);
    const motionScale = this.reducedMotion ? 0.3 : 1;
    this.paletteTravel += elapsed * this.paletteVelocity * motionScale;
    this.palettePhase = this.paletteTravel % 1;
    this.stage.style.setProperty("--bass", visualBass.toFixed(3));
    this.stage.style.setProperty("--mids", visualMids.toFixed(3));
    this.stage.style.setProperty("--treble", visualTreble.toFixed(3));
    this.stage.style.setProperty("--melody", this.melodyPresence.toFixed(3));
    this.stage.style.setProperty("--palette-phase", this.palettePhase.toFixed(4));
    this.stage.style.setProperty("--palette-travel", this.paletteTravel.toFixed(4));
    this.stage.style.setProperty("--drop-contrast", dropContrast.toFixed(3));
    this.stage.dataset.bass = visualBass.toFixed(3);
    this.stage.dataset.mids = visualMids.toFixed(3);
    this.stage.dataset.treble = visualTreble.toFixed(3);
    this.stage.dataset.audioFlux = this.audioFlux.toFixed(4);
    this.stage.dataset.impactEnergy = this.impactEnergy.toFixed(4);
    this.stage.dataset.relativeFlux = this.relativeFlux.toFixed(4);
    this.stage.dataset.relativeImpact = this.relativeImpact.toFixed(4);
    this.stage.dataset.transientDrive = this.transientDrive.toFixed(4);
    this.stage.dataset.melodyPresence = this.melodyPresence.toFixed(4);
    this.stage.dataset.melodyMotion = this.melodyMotion.toFixed(4);
    this.stage.dataset.paletteVelocity = this.paletteVelocity.toFixed(4);
    const progress = this.audio.duration ? this.audio.currentTime / this.audio.duration : 0;
    this.stage.style.setProperty("--progress", progress.toFixed(4));
    this.updateCornerSweep(time);
    this.captureTelemetry(time);

    if (this.frame % 3 === 0) {
      this.meters.bass.style.width = `${Math.max(3, visualBass * 100)}%`;
      this.meters.mids.style.width = `${Math.max(3, visualMids * 100)}%`;
      this.meters.treble.style.width = `${Math.max(3, visualTreble * 100)}%`;
    }
  }

  draw(time) {
    const ctx = this.context;
    if (!ctx || !this.width || !this.height) return;

    const ratio = this.pixelRatio || 1;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.mode === "liquid-chrome") {
      this.liquidRenderer.render(time, {
        bass: this.visualBass,
        mids: this.visualMids,
        treble: this.visualTreble,
        transient: this.transientDrive,
        melody: this.melodyPresence,
        palettePhase: this.palettePhase
      });
      this.drawTrackLine(ctx, time);
      return;
    }

    const centerX = this.width / 2;
    const centerY = this.height / 2;
    const smallest = Math.min(this.width, this.height);
    const coverRadius = Math.min(smallest * 0.245, 205);
    const orbitRadiusX = Math.min(this.width * 0.41, coverRadius * 1.86);
    const orbitRadiusY = Math.min(this.height * 0.39, coverRadius * 1.67);
    const breath = this.reducedMotion || this.isPlaying ? 0 : Math.sin(time * 0.00038) * 1.4;
    const bassDepth = this.visualBass * Math.min(54, smallest * 0.07);
    const midBody = this.visualMids * Math.min(34, smallest * 0.048);
    const trebleLight = Math.min(1, this.visualTreble * 1.35);

    this.drawColorField(ctx, centerX, centerY, coverRadius);
    this.drawOuterHalo(ctx, centerX, centerY, orbitRadiusX, orbitRadiusY, breath, bassDepth);
    this.drawArchiveOrbit(ctx, centerX, centerY, orbitRadiusX, orbitRadiusY, trebleLight, time);
    this.drawSpectrumBody(ctx, centerX, centerY, coverRadius, midBody);
    this.drawProgressArc(ctx, centerX, centerY, coverRadius);
    this.drawCornerSignals(ctx, trebleLight, time);
    this.drawTrackLine(ctx, time);
  }

  drawColorField(ctx, centerX, centerY, coverRadius) {
    const sides = 6;
    const bass = this.visualBass;
    const mids = this.visualMids;
    const treble = this.visualTreble;
    const transientAccent = Math.max(0, this.transientDrive - 0.5) * 0.02;
    const punch = Math.min(0.08, this.impactEnergy * 1.4 + this.audioFlux * 0.18 + transientAccent);
    const profile = { base: 1.36, cap: 1.74, bass: 0.21, mids: 0.115, melody: 0.03, punch: 1.02 };
    const melodicLift = this.melodyPresence * profile.melody
      + Math.min(0.008, this.melodyMotion * 0.42);
    const fieldTarget = Math.min(profile.cap,
      profile.base
      + bass * profile.bass
      + mids * profile.mids
      + punch * profile.punch
      + melodicLift
    );
    this.fieldScale = followBand(this.fieldScale, fieldTarget, 0.2 + this.transientDrive * 0.04, 0.085);
    this.stage.style.setProperty("--field-scale", this.fieldScale.toFixed(4));
    this.stage.style.setProperty("--field-rotation", "0");
    this.stage.dataset.fieldScale = this.fieldScale.toFixed(4);
    const baseRadius = coverRadius * this.fieldScale;
    const rotation = -Math.PI / 2;
    const vertices = [];

    for (let index = 0; index < sides; index += 1) {
      const angle = rotation + (index / sides) * TAU;
      const bin = this.frequencyData?.length
        ? this.frequencyData[Math.min(this.frequencyData.length - 1, 3 + index * 14)] / 255
        : 0;
      const band = index % 3 === 0 ? bass : index % 3 === 1 ? mids : treble;
      const radius = baseRadius + coverRadius * (
        bin * 0.055
        + band * 0.05
        + punch * 0.14
        + this.melodyPresence * 0.006
      );
      vertices.push({
        x: centerX + Math.cos(angle) * radius,
        y: centerY + Math.sin(angle) * radius
      });
    }

    const fieldRadius = coverRadius * (1.62 + bass * 0.28 + punch * 0.4 + melodicLift * 0.45);
    const highPresence = Math.max(0, this.intensity - 1) * 0.13;
    const paletteColors = this.getSignalColors();
    const contrastBoost = 1 + this.paletteMonochrome * 0.48;
    const bandEnergies = [bass, mids, treble];
    const fields = paletteColors.map((_, index) => {
      const band = index % 3;
      return {
        color: colorAt(paletteColors, this.palettePhase + index / paletteColors.length),
        angle: -Math.PI / 2 + (index / paletteColors.length) * TAU,
        energy: bandEnergies[band],
        band
      };
    });

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.filter = `saturate(${1.18 + this.intensity * 0.16})`;
    fields.forEach((field) => {
      const travel = coverRadius * (0.42 + field.energy * 0.22 + punch * 0.24);
      const x = centerX + Math.cos(field.angle) * travel;
      const y = centerY + Math.sin(field.angle) * travel;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, fieldRadius);
      gradient.addColorStop(0, rgba(field.color, (0.052 + highPresence * 0.055 + field.energy * 0.13) * contrastBoost));
      gradient.addColorStop(0.38, rgba(field.color, (0.03 + highPresence * 0.03 + field.energy * 0.078) * contrastBoost));
      gradient.addColorStop(1, rgba(field.color, 0));
      ctx.fillStyle = gradient;
      ctx.fillRect(centerX - fieldRadius, centerY - fieldRadius, fieldRadius * 2, fieldRadius * 2);
    });
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    vertices.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.clip();
    const membraneColor = mixHex(colorAt(paletteColors, this.palettePhase + 0.11), this.palette.highlight, 0.1);
    ctx.fillStyle = rgba(membraneColor, (0.085 + bass * 0.06 + melodicLift * 0.08) * contrastBoost);
    ctx.fill();
    ctx.globalCompositeOperation = "screen";
    ctx.filter = `saturate(${1.22 + this.intensity * 0.14})`;

    fields.forEach((field) => {
      const travel = coverRadius * (0.28 + field.energy * 0.18 + punch * 0.2);
      const x = centerX + Math.cos(field.angle) * travel;
      const y = centerY + Math.sin(field.angle) * travel;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, fieldRadius);
      gradient.addColorStop(0, rgba(field.color, (0.105 + highPresence * 0.09 + field.energy * 0.2) * contrastBoost));
      gradient.addColorStop(0.46, rgba(field.color, (0.045 + highPresence * 0.045 + field.energy * 0.105) * contrastBoost));
      gradient.addColorStop(1, rgba(field.color, 0));
      ctx.fillStyle = gradient;
      ctx.fillRect(centerX - fieldRadius, centerY - fieldRadius, fieldRadius * 2, fieldRadius * 2);
    });

    ctx.restore();

    ctx.save();
    ctx.beginPath();
    vertices.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    const outlineColor = mixHex(colorAt(paletteColors, this.palettePhase + 0.58), this.palette.highlight, 0.22);
    const shadowColor = colorAt(paletteColors, this.palettePhase + 0.19);
    ctx.strokeStyle = rgba(outlineColor, Math.min(0.98, (0.52 + mids * 0.34 + punch * 0.42 + melodicLift * 0.35) * contrastBoost));
    ctx.lineWidth = 1.5 + mids * 1.45 + punch * 1.35 + this.paletteMonochrome * 0.55;
    ctx.shadowColor = rgba(shadowColor, 0.52 + bass * 0.25);
    ctx.shadowBlur = 12 + bass * 20 + punch * 12 + melodicLift * 10;
    ctx.stroke();
    ctx.restore();
  }

  drawOuterHalo(ctx, centerX, centerY, radiusX, radiusY, breath, bassDepth) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const paletteColors = this.getSignalColors();
    const progress = this.audio.duration ? this.audio.currentTime / this.audio.duration : 0;
    const lateProgress = Math.max(0, Math.min(1, (progress - 0.52) / 0.48));
    const lateEase = lateProgress * lateProgress * (3 - 2 * lateProgress);
    const progressGlow = lateEase * (0.025 + this.audioEnergy * 0.12 + this.impactEnergy * 0.65);
    const rings = [
      { scale: 1.03, color: colorAt(paletteColors, this.palettePhase + 0.06), alpha: 0.16, width: 1 },
      { scale: 1.13, color: colorAt(paletteColors, this.palettePhase + 0.39), alpha: 0.12, width: 1 },
      { scale: 1.25, color: colorAt(paletteColors, this.palettePhase + 0.72), alpha: 0.075, width: 0.8 }
    ];

    rings.forEach((ring, index) => {
      const reactive = bassDepth * (1 - index * 0.17);
      ctx.beginPath();
      ctx.ellipse(
        centerX,
        centerY,
        radiusX * ring.scale + reactive + breath,
        radiusY * ring.scale + reactive * 0.72 + breath,
        0,
        0,
        TAU
      );
      ctx.strokeStyle = rgba(ring.color, ring.alpha + this.visualBass * 0.1 + progressGlow * (1 - index * 0.16));
      ctx.lineWidth = ring.width + lateEase * this.audioEnergy * 0.45;
      ctx.shadowColor = rgba(ring.color, 0.42);
      ctx.shadowBlur = 7 + this.visualBass * 14 + progressGlow * 46;
      ctx.stroke();
    });
    ctx.restore();
  }

  drawArchiveOrbit(ctx, centerX, centerY, radiusX, radiusY, trebleLight, time) {
    this.updateNodePulses(time);
    const paletteColors = this.getSignalColors();
    const bandEnergies = [
      this.visualBass,
      this.visualMids,
      this.visualTreble
    ];
    const nodes = Array.from({ length: this.trackCount }, (_, index) => {
      const angle = -Math.PI / 2 + (index / this.trackCount) * TAU;
      return { ...pointOnOrbit(centerX, centerY, radiusX, radiusY, angle), angle, index };
    });

    ctx.save();
    ctx.beginPath();
    nodes.forEach((node, index) => {
      if (index === 0) ctx.moveTo(node.x, node.y);
      else ctx.lineTo(node.x, node.y);
    });
    ctx.closePath();
    ctx.strokeStyle = rgba(colorAt(paletteColors, this.palettePhase + 0.83), 0.105 + this.visualMids * 0.08);
    ctx.lineWidth = 0.75 + this.visualMids * 0.75;
    ctx.stroke();

    let strongestPulse = 0;
    nodes.forEach((node) => {
      const band = node.index % 3;
      const bandEnergy = bandEnergies[band];
      const pulse = this.nodePulses[node.index];
      let flare = 0;
      let colorPosition = this.palettePhase + node.index / Math.max(1, this.trackCount) + [0.02, 0.36, 0.69][band];
      if (pulse) {
        const progress = (time - pulse.startedAt) / pulse.duration;
        if (progress >= 0 && progress <= 1) {
          flare = Math.sin(progress * Math.PI) ** 2 * pulse.strength * (0.46 + bandEnergy * 0.72);
          colorPosition = pulse.colorPosition;
        } else if (progress > 1) {
          this.nodePulses[node.index] = null;
        }
      }
      strongestPulse = Math.max(strongestPulse, flare);
      const nodeColor = colorAt(paletteColors, colorPosition);

      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.lineTo(node.x, node.y);
      ctx.strokeStyle = rgba(nodeColor, node.index === this.trackIndex ? 0.2 + flare * 0.16 : 0.05 + flare * 0.18);
      ctx.lineWidth = 0.65 + flare * 0.7;
      ctx.stroke();

      const active = node.index === this.trackIndex;
      const radius = active
        ? 5.4 + this.visualBass * 4.2 + flare * 3.2
        : 2.1 + trebleLight * 1.25 + flare * 4.6;
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, TAU);
      ctx.fillStyle = rgba(nodeColor, active ? 0.92 : 0.28 + trebleLight * 0.24 + flare * 0.58);
      ctx.shadowColor = rgba(nodeColor, 0.74);
      ctx.shadowBlur = active ? 15 + this.visualBass * 18 + flare * 14 : 4 + trebleLight * 8 + flare * 22;
      ctx.fill();

      if (active || flare > 0.08) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius + 5 + this.visualBass * 5 + flare * 5, 0, TAU);
        ctx.strokeStyle = rgba(colorAt(paletteColors, colorPosition + 0.14), 0.16 + this.visualTreble * 0.26 + flare * 0.38);
        ctx.lineWidth = 0.75 + flare * 0.8;
        ctx.stroke();
      }
    });
    this.stage.style.setProperty("--node-pulse", Math.min(1, strongestPulse).toFixed(3));
    ctx.restore();
  }

  drawSpectrumBody(ctx, centerX, centerY, radius, midBody) {
    const points = 72;
    const rotation = 0;
    const paletteColors = this.getSignalColors();
    const signalColors = paletteColors.length > 4 ? paletteColors.slice(2) : paletteColors;
    const spectrumColor = colorAt(signalColors, this.palettePhase + 0.38);
    const melodicArticulation = this.melodyPresence * 0.12;
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(rotation);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.28, 0, TAU);
    ctx.strokeStyle = rgba(colorAt(signalColors, this.palettePhase + 0.72), 0.23 + this.visualBass * 0.18);
    ctx.lineWidth = 0.85 + this.visualBass * 0.75;
    ctx.stroke();
    ctx.beginPath();

    for (let index = 0; index <= points; index += 1) {
      const normalized = index / points;
      const angle = normalized * TAU;
      const bin = this.frequencyData?.length
        ? this.frequencyData[Math.min(this.frequencyData.length - 1, Math.floor(normalized * 84))] / 255
        : 0;
      const symmetry = Math.abs(Math.sin(angle * 3.5));
      const articulation = this.transientDrive * (1.2 + bin * 2.8);
      const amplitude = midBody * (0.3 + bin * 0.8)
        + symmetry * this.visualTreble * 5
        + articulation
        + melodicArticulation * (0.8 + bin * 2.1);
      const currentRadius = radius * 1.28 + amplitude;
      const x = Math.cos(angle) * currentRadius;
      const y = Math.sin(angle) * currentRadius;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.closePath();
    ctx.strokeStyle = rgba(spectrumColor, 0.38 + this.visualMids * 0.46 + this.audioFlux * 0.28 + this.transientDrive * 0.12 + melodicArticulation * 0.16);
    ctx.lineWidth = 1.15 + this.visualMids * 1.85 + this.audioFlux * 1.3 + this.transientDrive * 0.5 + melodicArticulation * 0.55;
    ctx.shadowColor = rgba(spectrumColor, 0.58);
    ctx.shadowBlur = 6 + this.visualTreble * 9 + this.transientDrive * 5 + melodicArticulation * 7;
    ctx.stroke();
    ctx.restore();
  }

  drawProgressArc(ctx, centerX, centerY, radius) {
    const progress = this.audio.duration ? this.audio.currentTime / this.audio.duration : 0;
    const arcRadius = radius * 1.055;
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, arcRadius, -Math.PI / 2, -Math.PI / 2 + TAU * progress);
    const progressColor = colorAt(this.getSignalColors(), this.palettePhase + 0.7);
    ctx.strokeStyle = rgba(progressColor, 0.72);
    ctx.lineWidth = 1.5;
    ctx.shadowColor = rgba(progressColor, 0.5);
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.restore();
  }

  drawCornerSignals(ctx, trebleLight, time) {
    if (trebleLight < 0.05) return;
    const padding = 28;
    const pulse = this.reducedMotion
      ? 1
      : Math.min(1, 0.5 + trebleLight * 0.28 + this.audioFlux * 2.4);
    const length = 13 + trebleLight * 10;
    const corners = [
      [padding, padding, 1, 1],
      [this.width - padding, padding, -1, 1],
      [this.width - padding, this.height - padding, -1, -1],
      [padding, this.height - padding, 1, -1]
    ];
    ctx.save();
    const trebleColor = colorAt(this.getSignalColors(), this.palettePhase + 0.68);
    ctx.strokeStyle = rgba(trebleColor, Math.min(0.5, trebleLight * 0.4) * pulse);
    ctx.lineWidth = 1;
    corners.forEach(([x, y, directionX, directionY]) => {
      ctx.beginPath();
      ctx.moveTo(x, y + directionY * length);
      ctx.lineTo(x, y);
      ctx.lineTo(x + directionX * length, y);
      ctx.stroke();
    });
    ctx.restore();
  }

  // ── The track line ─────────────────────────────────────────────────────────────────────────────────────
  // A straight line along the bottom of the stage that shows the whole track: how far in it is and, for an
  // episode, where its sentences fall (taller where they come quicker). It uses only what the player already
  // holds: the sentence start times handed to setCues() (plain numbers of seconds) and the audio clock, both
  // read-only. No words and no audio data. In full screen it becomes a strip with the track's name and time,
  // which full screen did not show before. Its color follows the cover's palette like the progress arc.
  buildTrackLine(columns, duration) {
    const cues = this.cues;
    const key = cues
      ? `${cues.length}|${cues[0]}|${cues[cues.length - 1]}|${columns}|${Math.round(duration)}`
      : `none|${columns}`;
    if (this.trackLineKey === key) return this.trackLineLevels;
    let levels = null;
    if (cues && duration > 0 && columns > 0) {
      const counts = new Float32Array(columns);
      for (const cue of cues) {
        const column = Math.floor((cue / duration) * columns);
        if (column >= 0 && column < columns) counts[column] += 1;
      }
      // soften neighbours, so a short episode on a wide screen still reads as one line
      levels = new Float32Array(columns);
      let peak = 0;
      for (let index = 0; index < columns; index += 1) {
        levels[index] = counts[index] * 0.5 + (counts[index - 1] || 0) * 0.25 + (counts[index + 1] || 0) * 0.25;
        if (levels[index] > peak) peak = levels[index];
      }
      for (let index = 0; index < columns && peak > 0; index += 1) levels[index] = Math.pow(levels[index] / peak, 0.8);
    }
    this.trackLineKey = key;
    this.trackLineLevels = levels;
    return levels;
  }

  drawTrackLine(ctx, time) {
    const audio = this.audio;
    const cues = this.cues;
    const lastCue = cues ? cues[cues.length - 1] : 0;
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? Math.max(audio.duration, lastCue) : lastCue;
    const now = audio.currentTime || 0;
    const progress = duration > 0 ? Math.min(1, Math.max(0, now / duration)) : 0;
    const full = (document.fullscreenElement || document.webkitFullscreenElement) === this.stage;
    const wide = this.width >= 700;
    const pad = full ? (wide ? 40 : 22) : 0;
    const left = pad;
    const right = this.width - pad;
    const span = right - left;
    if (span < 40) return;

    if (!this.trackLineBound) this.bindTrackLine();
    this.trackLineGeometry = { left, span };
    // a press (or, with a mouse, a hover) lifts the line and shows the time under the finger
    const scrub = this.trackLineScrub ?? null;
    const hover = scrub === null ? this.trackLineHover ?? null : null;
    const wanted = scrub !== null ? 1 : hover !== null ? 0.45 : 0;
    this.trackLineLift = (this.trackLineLift || 0) + (wanted - (this.trackLineLift || 0)) * (this.reducedMotion ? 1 : 0.25);
    const restBar = full ? (wide ? 30 : 22) : Math.max(6, Math.min(12, this.height * 0.026));
    const maxBar = restBar * (1 + this.trackLineLift * 0.9);
    // on a laptop the stage can run below the window; the line then rides the bottom of the window (see dockTrackLine)
    const base = full ? this.height - (wide ? 38 : 30) : this.height - (this.trackLineInset || 0);
    const step = wide ? 4 : 3;
    const barWidth = step - 1;
    const columns = Math.floor(span / step);
    const levels = this.buildTrackLine(columns, duration);
    const lit = colorAt(this.getSignalColors(), this.palettePhase + 0.7);
    const rest = this.palette.highlight;
    // The played part stays one bright color (the cover's highlight, warmed a little by the moving palette color).
    // The moving color alone passes through dark tones, and the played part would fade into the rest.
    const played = mixHex(rest, lit, 0.28);
    // while a finger is on the line, the lit part follows the finger
    const head = left + span * (scrub !== null ? scrub : progress);

    // a new sentence lifts the line at the playhead for a moment
    if (cues && this.isPlaying) {
      let low = 0;
      let high = cues.length - 1;
      let current = -1;
      while (low <= high) {
        const middle = (low + high) >> 1;
        if (cues[middle] <= now) { current = middle; low = middle + 1; } else high = middle - 1;
      }
      if (current !== this.trackLineCue) {
        this.trackLineCue = current;
        this.trackLinePulse = time;
      }
    }
    const pulseAge = this.trackLinePulse === undefined ? Infinity : time - this.trackLinePulse;
    const pulse = this.reducedMotion || pulseAge > 700 ? 0 : Math.exp(-pulseAge / 180);

    ctx.save();
    ctx.shadowBlur = 0;

    if (full) {
      // a soft shade under the strip, so the name and time read over any visual
      const shadeTop = base - maxBar - (wide ? 110 : 92);
      const shade = ctx.createLinearGradient(0, shadeTop, 0, this.height);
      shade.addColorStop(0, rgba(this.palette.background, 0));
      shade.addColorStop(0.55, rgba(this.palette.background, 0.62));
      shade.addColorStop(1, rgba(this.palette.background, 0.86));
      ctx.fillStyle = shade;
      ctx.fillRect(0, shadeTop, this.width, this.height - shadeTop);
    }

    if (levels) {
      // two passes, one color each: what is still to come, then what has played
      for (let pass = 0; pass < 2; pass += 1) {
        ctx.fillStyle = pass ? rgba(played, 0.95) : rgba(rest, full ? 0.3 : 0.24);
        for (let index = 0; index < columns; index += 1) {
          const x = left + index * step;
          const played = x + barWidth / 2 <= head;
          if (played !== Boolean(pass)) continue;
          let height = 1 + levels[index] * (maxBar - 1);
          const away = Math.abs(x - head);
          if (pulse > 0 && away < 15) height += pulse * maxBar * 0.5 * (1 - away / 15);
          ctx.fillRect(x, base - height, barWidth, height);
        }
      }
    } else {
      // a song, or an episode with no sentence times: a plain progress hairline
      ctx.fillStyle = rgba(rest, full ? 0.3 : 0.22);
      ctx.fillRect(left, base - 1.5, span, 1.5);
      ctx.fillStyle = rgba(played, 0.95);
      ctx.fillRect(left, base - 1.5, span * (scrub !== null ? scrub : progress), 1.5);
    }

    if (duration > 0) {
      if (pulse > 0) {
        const beam = ctx.createLinearGradient(0, base - maxBar - 26, 0, base);
        beam.addColorStop(0, rgba(lit, 0));
        beam.addColorStop(1, rgba(lit, 0.34 * pulse));
        ctx.fillStyle = beam;
        ctx.fillRect(head - 5, base - maxBar - 26, 10, maxBar + 26);
      }
      ctx.fillStyle = rgba(mixHex(lit, "#ffffff", 0.55), 0.96);
      ctx.fillRect(head - 0.75, base - maxBar - 3, 1.5, maxBar + 3);
    }

    const pointed = scrub !== null ? scrub : hover;
    if (pointed !== null && duration > 0) {
      const x = left + span * pointed;
      const label = formatClock(pointed * duration);
      const utility = this.trackLineUtility || (this.trackLineUtility = getComputedStyle(this.stage).getPropertyValue("--utility").trim() || "monospace");
      ctx.fillStyle = rgba(mixHex(lit, "#ffffff", 0.55), scrub !== null ? 0.96 : 0.6);
      ctx.fillRect(x - 0.75, base - maxBar - 8, 1.5, maxBar + 8);
      ctx.font = `600 13px ${utility}`;
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "center";
      const half = ctx.measureText(label).width / 2 + 6;
      const labelX = Math.min(this.width - half, Math.max(half, x));
      ctx.lineJoin = "round";
      ctx.lineWidth = 5;
      ctx.strokeStyle = rgba(this.palette.background, 0.9);
      ctx.strokeText(label, labelX, base - maxBar - 13);
      ctx.fillStyle = rgba(mixHex(rest, "#ffffff", 0.6), scrub !== null ? 1 : 0.8);
      ctx.fillText(label, labelX, base - maxBar - 13);
    }

    if (full) {
      if (!this.trackLineFonts) {
        const titleElement = document.getElementById("track-title");
        const titleStyle = titleElement ? getComputedStyle(titleElement) : null;
        this.trackLineFonts = {
          title: titleStyle?.fontFamily || "sans-serif",
          weight: titleStyle?.fontWeight || "700",
          upper: titleStyle?.textTransform === "uppercase",
          utility: getComputedStyle(this.stage).getPropertyValue("--utility").trim() || "monospace"
        };
      }
      const fonts = this.trackLineFonts;
      const written = document.getElementById("track-title")?.textContent?.trim() || "";
      const title = fonts.upper ? written.toUpperCase() : written;
      const line = document.getElementById("now-release")?.textContent?.trim() || "";
      const textBase = base - maxBar - (wide ? 16 : 12);
      ctx.textBaseline = "alphabetic";

      const clock = duration > 0 ? `${formatClock(now)} / ${formatClock(duration)}` : formatClock(now);
      ctx.font = `13px ${fonts.utility}`;
      ctx.textAlign = "right";
      ctx.fillStyle = rgba(rest, 0.84);
      ctx.fillText(clock, right, textBase);
      const room = span - ctx.measureText(clock).width - 18;

      let size = wide ? 30 : 22;
      let shown = title;
      ctx.textAlign = "left";
      ctx.font = `${fonts.weight} ${size}px ${fonts.title}`;
      while (size > 15 && ctx.measureText(shown).width > room) {
        size -= 1;
        ctx.font = `${fonts.weight} ${size}px ${fonts.title}`;
      }
      while (shown.length > 4 && ctx.measureText(shown).width > room) shown = `${shown.slice(0, -2).trimEnd()}…`;
      ctx.fillStyle = rgba(mixHex(rest, "#ffffff", 0.6), 0.97);
      ctx.fillText(shown, left, textBase);

      if (line) {
        ctx.font = `12px ${fonts.utility}`;
        ctx.fillStyle = rgba(lit, 0.92);
        ctx.fillText(line, left, textBase - size - 5, span);
      }
    }
    ctx.restore();
  }

  // ── Pressing the track line ─────────────────────────────────────────────────────────────────────────────
  // The line is also a way to move through the track: press it to jump there, or press and slide along it.
  // One invisible strip (.track-line-hit, sized in styles.css) takes the press. Nothing here seeks on its own:
  // it moves the page's own seek slider (#seek) and fires that slider's events, so the jump runs through the
  // player's existing seek code. A press that turns into a page scroll is dropped and the slider is put back.
  bindTrackLine() {
    this.trackLineBound = true;
    const seek = document.getElementById("seek");
    if (!seek) return;
    const strip = document.createElement("div");
    strip.className = "track-line-hit";
    strip.setAttribute("aria-hidden", "true");
    this.stage.append(strip);

    let pointer = null;
    let before = "0";
    const fractionAt = (event) => {
      const bounds = this.stage.getBoundingClientRect();
      const geometry = this.trackLineGeometry || { left: 0, span: bounds.width };
      return Math.min(1, Math.max(0, (event.clientX - bounds.left - geometry.left) / Math.max(1, geometry.span)));
    };
    const show = (value) => {
      seek.value = value;
      seek.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const follow = (event) => {
      this.trackLineScrub = fractionAt(event);
      show(String(Math.round(this.trackLineScrub * 1000)));
    };
    const finish = (event, jump) => {
      if (pointer !== event.pointerId) return;
      pointer = null;
      this.trackLineScrub = null;
      strip.classList.remove("is-held");
      if (jump) {
        seek.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        show(before);
        seek.dispatchEvent(new Event("pointercancel"));
      }
    };

    strip.addEventListener("pointerdown", (event) => {
      if (event.button > 0 || pointer !== null) return;
      pointer = event.pointerId;
      before = seek.value;
      strip.classList.add("is-held");
      this.trackLineHover = null;
      try {
        strip.setPointerCapture(event.pointerId);
      } catch {}
      seek.dispatchEvent(new Event("pointerdown"));
      follow(event);
    });
    strip.addEventListener("pointermove", (event) => {
      if (pointer === event.pointerId) follow(event);
      else if (pointer === null && event.pointerType === "mouse") this.trackLineHover = fractionAt(event);
    });
    strip.addEventListener("pointerup", (event) => finish(event, true));
    strip.addEventListener("pointercancel", (event) => finish(event, false));
    strip.addEventListener("pointerleave", () => {
      this.trackLineHover = null;
    });

    // Where the stage is taller than the window (1366 x 768 laptops: by 108 px), its bottom edge is off screen.
    // The line and its strip then sit at the bottom of the window, and go back to the stage's own bottom edge
    // once that is scrolled into view. Measured on scroll and resize only, never per frame.
    this.dockTrackLine = () => {
      const full = (document.fullscreenElement || document.webkitFullscreenElement) === this.stage;
      const bounds = this.stage.getBoundingClientRect();
      const below = full ? 0 : Math.max(0, bounds.bottom - window.innerHeight);
      const inset = Math.round(Math.min(below, Math.max(0, bounds.height - 160)));
      if (inset === this.trackLineInset) return;
      this.trackLineInset = inset;
      strip.style.bottom = `${inset}px`;
    };
    window.addEventListener("scroll", this.dockTrackLine, { passive: true });
    window.addEventListener("resize", this.dockTrackLine, { passive: true });
    document.addEventListener("fullscreenchange", this.dockTrackLine);
    document.addEventListener("webkitfullscreenchange", this.dockTrackLine);
    this.dockTrackLine();
  }

  // Sharpness pacing (see resize()). Start at the old 2x, climb half a step at a time toward the screen's own
  // density while frames stay clean, and step back if they start running long. One rough patch gets a second
  // try ten seconds later; a second one holds the lower level. Each look, and full screen, is paced on its own,
  // because each costs a different amount to draw. A held level is remembered on this device for two weeks
  // (localStorage, never sent anywhere), so a phone that cannot keep up is not asked again on every visit.
  paceSharpness(time) {
    const device = window.devicePixelRatio || 1;
    const elapsed = time - (this.sharpLastTime ?? time);
    this.sharpLastTime = time;
    if (device <= 2) return;
    const full = (document.fullscreenElement || document.webkitFullscreenElement) === this.stage;
    const scene = `${this.mode}|${full ? "full" : "stage"}`;
    if (scene !== this.sharpScene) {
      this.sharpScene = scene;
      this.sharpHold = false;
      this.sharpStrikes = 0;
      this.sharpWait = 0;
      this.sharpFrames = 0;
      this.sharpSlow = 0;
      let start = 2;
      try {
        const kept = JSON.parse(localStorage.getItem(`rg-player-sharpness:${scene}`) || "null");
        if (kept && kept.cap >= 2 && kept.cap <= device && Date.now() - kept.at < 14 * 86400000) {
          start = kept.cap;
          this.sharpHold = true;
        }
      } catch {}
      if ((this.sharpCap || 2) !== start) {
        this.sharpCap = start;
        this.resize();
      }
      return;
    }
    if (this.sharpHold || !(elapsed > 0 && elapsed < 250)) return;
    if (this.sharpWait > 0) {
      this.sharpWait -= 1;
      return;
    }
    this.sharpFrames = (this.sharpFrames || 0) + 1;
    if (elapsed > 24) this.sharpSlow = (this.sharpSlow || 0) + 1;
    if (this.sharpFrames < 90) return;
    const slowShare = (this.sharpSlow || 0) / this.sharpFrames;
    this.sharpFrames = 0;
    this.sharpSlow = 0;
    const cap = this.sharpCap || 2;
    if (slowShare > 0.2 && cap > 2) {
      this.sharpCap = Math.max(2, cap - 0.5);
      this.sharpStrikes = (this.sharpStrikes || 0) + 1;
      if (this.sharpStrikes >= 2) {
        this.sharpHold = true;
        try {
          localStorage.setItem(`rg-player-sharpness:${scene}`, JSON.stringify({ cap: this.sharpCap, at: Date.now() }));
        } catch {}
      } else this.sharpWait = 600;
      this.resize();
    } else if (slowShare < 0.05 && cap < device) {
      this.sharpCap = Math.min(device, cap + 0.5);
      this.resize();
    }
  }

  tick(time) {
    this.frame += 1;
    this.paceSharpness(time);
    this.readAudio(time);
    this.draw(time);
    requestAnimationFrame(this.tick);
  }
}
