import type { ComponentType } from "react";
import type { GameStatsKey } from "@/lib/stats";
import PowerWasher from "@/games/power-washer/PowerWasher";
import CarWash from "@/games/car-wash/CarWash";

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
    slug: "car-wash",
    title: "Car Wash",
    tagline: "Soap up a filthy car and rinse it back to a showroom shine.",
    statsKey: "carwash",
    Component: CarWash,
  },
];

export const getGame = (slug: string) => games.find((g) => g.slug === slug);
