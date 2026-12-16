import type { ComponentType } from "react";
import type { GameStatsKey } from "@/lib/stats";
import PowerWasher from "@/games/power-washer/PowerWasher";
import LawnMower from "@/games/lawn-mower/LawnMower";
import SandGarden from "@/games/sand-garden/SandGarden";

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
  {
    slug: "lawn-mower",
    title: "Lawn Mower",
    tagline: "Mow neat stripes into a very overgrown lawn.",
    statsKey: "mower",
    Component: LawnMower,
  },
  {
    slug: "sand-garden",
    title: "Zen Sand Garden",
    tagline: "Rake slow patterns. Place a stone. Smooth it all away.",
    statsKey: "sand",
    Component: SandGarden,
  },
];

export const getGame = (slug: string) => games.find((g) => g.slug === slug);
