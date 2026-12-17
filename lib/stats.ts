"use client";

import { useSyncExternalStore } from "react";

export type Stats = {
  washer: { areaCleaned: number; surfaces: number };
  carwash: { areaCleaned: number; cars: number };
  chalk: { areaCleaned: number; pavements: number };
  windows: { areaCleaned: number; windows: number };
  totalSeconds: number;
};

export type GameStatsKey = "washer" | "carwash" | "chalk" | "windows";

const KEY = "boring.stats.v1";
const FLUSH_MS = 2000;

/** Arbitrary but consistent conversion from screen pixels to "real" units. */
export const PX_PER_METER = 220;

const empty = (): Stats => ({
  washer: { areaCleaned: 0, surfaces: 0 },
  carwash: { areaCleaned: 0, cars: 0 },
  chalk: { areaCleaned: 0, pavements: 0 },
  windows: { areaCleaned: 0, windows: 0 },
  totalSeconds: 0,
});

let cache: Stats | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function read(): Stats {
  if (cache) return cache;
  const base = empty();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Stats>;
      cache = {
        washer: { ...base.washer, ...parsed.washer },
        carwash: { ...base.carwash, ...parsed.carwash },
        chalk: { ...base.chalk, ...parsed.chalk },
        windows: { ...base.windows, ...parsed.windows },
        totalSeconds: parsed.totalSeconds ?? 0,
      };
      return cache;
    }
  } catch {}
  cache = base;
  return cache;
}

export function flushStats() {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!cache) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {}
}

function update(next: Stats) {
  cache = next;
  listeners.forEach((l) => l());
  if (!flushTimer) flushTimer = setTimeout(flushStats, FLUSH_MS);
}

export function addStat<G extends GameStatsKey>(game: G, key: keyof Stats[G], amount: number) {
  if (!amount) return;
  const s = read();
  const group = s[game] as Record<string, number>;
  update({ ...s, [game]: { ...group, [key]: group[key as string] + amount } });
}

export function addSeconds(seconds: number) {
  const s = read();
  update({ ...s, totalSeconds: s.totalSeconds + seconds });
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushStats);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flushStats();
  });
}

/** Lifetime stats, or null during server render / hydration. */
export function useStats(): Stats | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => null,
  );
}

export function formatArea(m2: number) {
  if (m2 >= 10000) return `${(m2 / 10000).toFixed(2)} ha`;
  if (m2 >= 100) return `${Math.round(m2).toLocaleString()} m²`;
  return `${m2.toFixed(1)} m²`;
}

export function formatDuration(seconds: number) {
  const s = Math.floor(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}
