"use client";

import { WasherGame } from "@/games/power-washer/PowerWasher";

export default function PavementChalk() {
  return (
    <WasherGame
      title="Pavement Chalk"
      surfaces={["chalk"]}
      statsKey="chalk"
      noun="pavement"
      soap={false}
      hint="Drag to spray (or tap Space). [ ] change nozzle. Chalk, mud and leaves all rinse off with water."
    />
  );
}
