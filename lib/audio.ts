"use client";

import { useSyncExternalStore } from "react";

const MUTE_KEY = "boring.muted";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted: boolean | null = null;
const muteListeners = new Set<() => void>();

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

type VoiceParams = { gain: number; frequency?: number };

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
  set({ gain, frequency }: VoiceParams, smoothing = 0.06) {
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

/** A gentle rising arpeggio for completions. */
export function chime(notes = [523.25, 659.25, 783.99, 1046.5], spacing = 0.09) {
  if (!ctx || !master) return;
  const start = ctx.currentTime + 0.02;
  notes.forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const t = start + i * spacing;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.12, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    osc.connect(gain).connect(master!);
    osc.start(t);
    osc.stop(t + 1.5);
  });
}
