import type { ComponentType } from "react";
import type { GameStatsKey } from "@/lib/stats";
import PowerWasher from "@/games/power-washer/PowerWasher";
import CarWash from "@/games/car-wash/CarWash";
import PavementChalk from "@/games/pavement-chalk/PavementChalk";
import WindowWash from "@/games/window-wash/WindowWash";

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
  {
    slug: "pavement-chalk",
    title: "Pavement Chalk",
    tagline: "Hose hopscotch, muddy footprints and soggy leaves off the pavement.",
    statsKey: "chalk",
    Component: PavementChalk,
  },
  {
    slug: "window-wash",
    title: "Window Wash",
    tagline: "Rinse, soap and squeegee grimy panes until they're streak-free.",
    statsKey: "windows",
    Component: WindowWash,
  },
];

export const getGame = (slug: string) => games.find((g) => g.slug === slug);
