"use client";

import { WasherGame } from "@/games/power-washer/PowerWasher";

export default function WindowWash() {
  return (
    <WasherGame
      title="Window Wash"
      surfaces={["window"]}
      statsKey="windows"
      noun="window"
      squeegee
      hint="Rinse off the grime, soap the bird mess, then squeegee it dry. Q or 1–3 switches tools, [ ] changes size."
      touchHint="Rinse off the grime, soap the bird mess, then squeegee it dry. Switch tools and sizes below."
    />
  );
}
