"use client";

import { formatArea, formatDistance, formatDuration, type GameStatsKey, useStats } from "@/lib/stats";

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

export function GameStatLine({ statsKey }: { statsKey: GameStatsKey }) {
  const stats = useStats();
  if (!stats) return <span>&nbsp;</span>;
  switch (statsKey) {
    case "washer":
      return stats.washer.areaCleaned > 0 ? (
        <span>
          {formatArea(stats.washer.areaCleaned)} washed · {plural(stats.washer.surfaces, "surface")}
        </span>
      ) : (
        <span>Not yet washed anything</span>
      );
    case "mower":
      return stats.mower.areaMowed > 0 ? (
        <span>
          {formatArea(stats.mower.areaMowed)} mowed · {plural(stats.mower.lawns, "lawn")}
        </span>
      ) : (
        <span>Grass is getting long</span>
      );
    case "sand":
      return stats.sand.distanceRaked > 0 ? (
        <span>
          {formatDistance(stats.sand.distanceRaked)} raked · {plural(stats.sand.smooths, "smooth")}
        </span>
      ) : (
        <span>Undisturbed sand</span>
      );
  }
}

export function LifetimeStats() {
  const stats = useStats();
  if (!stats || stats.totalSeconds < 1) return null;
  return (
    <p className="text-sm text-muted">
      You&apos;ve spent <span className="font-medium text-foreground">{formatDuration(stats.totalSeconds)}</span> being
      productively unproductive.
    </p>
  );
}
