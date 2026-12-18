"use client";

import { useSyncExternalStore } from "react";

const MUTE_KEY = "boring.muted";
const AMBIENCE_KEY = "boring.ambience";

export type Ambience = "off" | "rain" | "birds";
export const AMBIENCES: Ambience[] = ["off", "rain", "birds"];

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted: boolean | null = null;
const muteListeners = new Set<() => void>();
let ambience: Ambience | null = null;
const ambienceListeners = new Set<() => void>();
/** True while a game is on screen; the ambience bed only plays then. */
let ambienceWanted = false;
let playingAmbience: Ambience = "off";
let ambienceBed: { stop: () => void } | null = null;

function readMuted(): boolean {
  if (muted === null) {
    try {
      muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      muted = false;
    }
  }
  return muted;
}

/** Creates or resumes the AudioContext. Call from a user gesture. */
export function unlockAudio() {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = readMuted() ? 0 : 1;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  syncAmbience();
}

function getNoiseBuffer(ac: AudioContext) {
  if (!noiseBuffer) {
    const length = ac.sampleRate * 2;
    noiseBuffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.02 * white) / 1.02;
      data[i] = white * 0.6 + brown * 2.5;
    }
  }
  return noiseBuffer;
}

export function isMuted() {
  return readMuted();
}

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {}
  if (ctx && master) master.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, 0.02);
  muteListeners.forEach((l) => l());
}

export function useMuted() {
  return useSyncExternalStore(
    (cb) => {
      muteListeners.add(cb);
      return () => muteListeners.delete(cb);
    },
    readMuted,
    () => false,
  );
}

function readAmbience(): Ambience {
  if (ambience === null) {
    try {
      const stored = localStorage.getItem(AMBIENCE_KEY);
      ambience = AMBIENCES.includes(stored as Ambience) ? (stored as Ambience) : "off";
    } catch {
      ambience = "off";
    }
  }
  return ambience;
}

export function setAmbience(value: Ambience) {
  ambience = value;
  try {
    localStorage.setItem(AMBIENCE_KEY, value);
  } catch {}
  syncAmbience();
  ambienceListeners.forEach((l) => l());
}

export function useAmbience() {
  return useSyncExternalStore(
    (cb) => {
      ambienceListeners.add(cb);
      return () => ambienceListeners.delete(cb);
    },
    readAmbience,
    () => "off" as Ambience,
  );
}

/** Lets the chosen ambience play while a game is mounted; it fades out when the game unmounts. */
export function setAmbienceActive(active: boolean) {
  ambienceWanted = active;
  syncAmbience();
}

function syncAmbience() {
  const kind = ambienceWanted && ctx && master ? readAmbience() : "off";
  if (kind === playingAmbience) return;
  ambienceBed?.stop();
  ambienceBed = null;
  playingAmbience = kind;
  if (kind === "rain") ambienceBed = startRain(ctx!, master!);
  else if (kind === "birds") ambienceBed = startBirds(ctx!, master!);
}

function loopedNoise(ac: AudioContext) {
  const source = ac.createBufferSource();
  source.buffer = getNoiseBuffer(ac);
  source.loop = true;
  source.start(0, Math.random() * source.buffer.duration);
  return source;
}

function filter(ac: AudioContext, type: BiquadFilterType, frequency: number, q = 0.7) {
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

function gainNode(ac: AudioContext, value: number) {
  const g = ac.createGain();
  g.gain.value = value;
  return g;
}

/** A bus that fades in now and fades out, then tears itself down, on stop. */
function fadingBus(ac: AudioContext, out: AudioNode, cleanup: () => void) {
  const bus = gainNode(ac, 0);
  bus.gain.setTargetAtTime(1, ac.currentTime, 0.8);
  bus.connect(out);
  return {
    bus,
    stop() {
      bus.gain.cancelScheduledValues(ac.currentTime);
      bus.gain.setTargetAtTime(0, ac.currentTime, 0.3);
      setTimeout(() => {
        cleanup();
        bus.disconnect();
      }, 1500);
    },
  };
}

/** Soft, steady rain: a wash of filtered noise with scattered droplets on top. */
function startRain(ac: AudioContext, out: AudioNode) {
  const sources: AudioBufferSourceNode[] = [];
  const { bus, stop } = fadingBus(ac, out, () => {
    clearInterval(timer);
    sources.forEach((s) => {
      s.stop();
      s.disconnect();
    });
  });

  const wash = loopedNoise(ac);
  wash.connect(filter(ac, "highpass", 500)).connect(filter(ac, "lowpass", 2600)).connect(gainNode(ac, 0.045)).connect(bus);
  const patter = loopedNoise(ac);
  patter.connect(filter(ac, "lowpass", 420)).connect(gainNode(ac, 0.05)).connect(bus);
  sources.push(wash, patter);

  const tick = 0.12;
  const timer = setInterval(() => {
    if (readMuted()) return;
    const drops = Math.random() < 0.55 ? 1 : Math.random() < 0.5 ? 2 : 0;
    for (let i = 0; i < drops; i++) {
      const t = ac.currentTime + 0.05 + Math.random() * tick;
      const src = ac.createBufferSource();
      src.buffer = getNoiseBuffer(ac);
      const env = gainNode(ac, 0);
      const peak = 0.012 + Math.random() * 0.02;
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.035 + Math.random() * 0.03);
      const pan = ac.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      src.connect(filter(ac, "bandpass", 1800 + Math.random() * 4200, 2.5)).connect(env).connect(pan).connect(bus);
      src.start(t, Math.random() * 1.5, 0.08);
    }
  }, tick * 1000);

  return { stop };
}

/** Distant birdsong over a light breeze. */
function startBirds(ac: AudioContext, out: AudioNode) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const breeze = loopedNoise(ac);
  const lfo = ac.createOscillator();
  const { bus, stop } = fadingBus(ac, out, () => {
    clearTimeout(timer);
    breeze.stop();
    breeze.disconnect();
    lfo.stop();
  });

  const breezeGain = gainNode(ac, 0.022);
  const lfoDepth = gainNode(ac, 0.012);
  lfo.frequency.value = 0.07;
  lfo.connect(lfoDepth).connect(breezeGain.gain);
  lfo.start();
  breeze.connect(filter(ac, "lowpass", 380)).connect(breezeGain).connect(bus);

  // Distance: roll off the top end and add a faint echo.
  const distant = filter(ac, "lowpass", 5200);
  const echo = ac.createDelay(1);
  echo.delayTime.value = 0.21;
  const feedback = gainNode(ac, 0.28);
  distant.connect(bus);
  distant.connect(echo).connect(feedback).connect(echo);
  echo.connect(gainNode(ac, 0.35)).connect(bus);

  const phrase = () => {
    if (!readMuted()) {
      const pan = ac.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      pan.connect(distant);
      const base = 2200 + Math.random() * 2000;
      const notes = 2 + Math.floor(Math.random() * 5);
      const rise = Math.random() < 0.5;
      let t = ac.currentTime + 0.05;
      for (let i = 0; i < notes; i++) {
        const dur = 0.05 + Math.random() * 0.1;
        const f0 = base * (0.9 + Math.random() * 0.25);
        const osc = ac.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(rise ? f0 * 0.8 : f0 * 1.25, t);
        osc.frequency.exponentialRampToValueAtTime(rise ? f0 * 1.25 : f0 * 0.8, t + dur);
        const env = gainNode(ac, 0);
        const peak = 0.012 + Math.random() * 0.014;
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(peak, t + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(env).connect(pan);
        osc.start(t);
        osc.stop(t + dur + 0.02);
        t += dur + 0.04 + Math.random() * 0.08;
      }
    }
    timer = setTimeout(phrase, 1600 + Math.random() * 5000);
  };
  timer = setTimeout(phrase, 800);

  return { stop };
}

type VoiceParams = { gain: number; frequency?: number; q?: number };

/** Looping filtered noise: spray hiss, rumble, whooshes. */
export class NoiseVoice {
  private gainNode: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private source: AudioBufferSourceNode | null = null;

  constructor(
    private filterType: BiquadFilterType,
    private baseFrequency: number,
    private q = 1,
  ) {}

  /** Smoothly moves the voice towards the given level (0 = silent). */
  set({ gain, frequency, q }: VoiceParams, smoothing = 0.06) {
    if (!ctx || !master) return;
    if (!this.source) {
      if (gain <= 0) return;
      this.filter = ctx.createBiquadFilter();
      this.filter.type = this.filterType;
      this.filter.frequency.value = this.baseFrequency;
      this.filter.Q.value = this.q;
      this.gainNode = ctx.createGain();
      this.gainNode.gain.value = 0;
      this.source = ctx.createBufferSource();
      this.source.buffer = getNoiseBuffer(ctx);
      this.source.loop = true;
      this.source.connect(this.filter).connect(this.gainNode).connect(master);
      this.source.start();
    }
    const t = ctx.currentTime;
    this.gainNode!.gain.setTargetAtTime(gain, t, smoothing);
    if (frequency !== undefined) this.filter!.frequency.setTargetAtTime(frequency, t, smoothing);
    if (q !== undefined) this.filter!.Q.setTargetAtTime(q, t, smoothing);
  }

  dispose() {
    try {
      this.source?.stop();
    } catch {}
    this.source?.disconnect();
    this.gainNode?.disconnect();
    this.source = null;
  }
}

/** A soft water-droplet blip, for a patch of stubborn grime letting go. */
export function pop({ delay = 0, pitch = 1, level = 1 } = {}) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + 0.01 + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(380 * pitch, t);
  osc.frequency.exponentialRampToValueAtTime(820 * pitch, t + 0.05);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.055 * level, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.16);
}

/** A brighter double blip for the last of the stubborn grime clearing. */
export function lift() {
  pop({ pitch: 0.9, level: 1.1 });
  pop({ delay: 0.09, pitch: 1.35, level: 0.9 });
  chime([1318.5], 0, 0.04);
}

/** A gentle rising arpeggio for completions. */
export function chime(notes = [523.25, 659.25, 783.99, 1046.5], spacing = 0.09, level = 0.12) {
  if (!ctx || !master) return;
  const start = ctx.currentTime + 0.02;
  notes.forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const t = start + i * spacing;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    osc.connect(gain).connect(master!);
    osc.start(t);
    osc.stop(t + 1.5);
  });
}
