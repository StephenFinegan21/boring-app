"use client";

import { WasherGame } from "@/games/power-washer/PowerWasher";

export default function CarWash() {
  return <WasherGame title="Car Wash" surfaces={["car"]} statsKey="carwash" noun="car" />;
}
