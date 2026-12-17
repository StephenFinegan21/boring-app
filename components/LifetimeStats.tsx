"use client";

import { formatArea, formatDuration, type GameStatsKey, useStats } from "@/lib/stats";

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
    case "carwash":
      return stats.carwash.cars > 0 ? (
        <span>
          {plural(stats.carwash.cars, "car")} washed · {formatArea(stats.carwash.areaCleaned)} of paintwork
        </span>
      ) : (
        <span>The car could do with a wash</span>
      );
    case "chalk":
      return stats.chalk.pavements > 0 ? (
        <span>
          {plural(stats.chalk.pavements, "pavement")} rinsed · {formatArea(stats.chalk.areaCleaned)} of chalk
        </span>
      ) : (
        <span>Someone&apos;s been drawing on the pavement</span>
      );
    case "windows":
      return stats.windows.windows > 0 ? (
        <span>
          {plural(stats.windows.windows, "window")} cleaned · {formatArea(stats.windows.areaCleaned)} of glass
        </span>
      ) : (
        <span>Can&apos;t see out for the grime</span>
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
