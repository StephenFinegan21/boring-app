import type { ComponentType } from "react";
import type { GameStatsKey } from "@/lib/stats";
import PowerWasher from "@/games/power-washer/PowerWasher";
export type GameDef = {
  slug: string;
  title: string;
  tagline: string;
  statsKey: GameStatsKey;
  Component: ComponentType;
};

export const games: GameDef[] = [
  {
    slug: "power-washer",
    title: "Power Washer",
    tagline: "Blast years of grime off brick, decking and paving.",
    statsKey: "washer",
    Component: PowerWasher,
  },
];

export const getGame = (slug: string) => games.find((g) => g.slug === slug);
