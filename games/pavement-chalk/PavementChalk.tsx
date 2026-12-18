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
      touchHint="Drag to spray. Chalk, mud and leaves all rinse off with water. Pick S, M or L below to change the nozzle."
    />
  );
}
