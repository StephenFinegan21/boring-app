"use client";

import { useEffect, useRef, useState } from "react";
import { GameShell } from "@/components/GameShell";
import { useCanvas } from "@/lib/useCanvas";
import { usePointerStroke } from "@/lib/usePointerStroke";
import { PowerWasherEngine, type Surface } from "./engine";

const DONE_TITLES: Record<Surface, string> = {
  brick: "Bricks: spotless.",
  decking: "Decking: like new.",
  paving: "Paving: pristine.",
};

export default function PowerWasher() {
  const [progress, setProgress] = useState(0);
  const [doneSurface, setDoneSurface] = useState<Surface | null>(null);
  const engineRef = useRef<PowerWasherEngine | null>(null);

  const engine = () => (engineRef.current ??= new PowerWasherEngine({ onProgress: setProgress, onComplete: setDoneSurface }));

  const canvasRef = useCanvas({
    onResize: (size) => engine().resize(size),
    onFrame: (ctx, dt) => engine().frame(ctx, dt),
  });

  usePointerStroke(canvasRef, {
    spacing: 4,
    onStart: (p) => engine().start(p),
    onMove: (points, current) => engine().move(points, current),
    onEnd: () => engine().end(),
    onHover: (p) => engine().hover(p),
    onLeave: () => engine().leave(),
  });

  useEffect(
    () => () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    },
    [],
  );

  const next = () => {
    engine().newLevel();
    setDoneSurface(null);
  };

  return (
    <GameShell
      title="Power Washer"
      progress={progress}
      hint="Press and drag to spray"
      onNew={next}
      newLabel="New surface"
      completion={doneSurface ? { title: DONE_TITLES[doneSurface], subtitle: "Not a speck left.", action: "Next surface" } : null}
    >
      <canvas ref={canvasRef} className="block h-full w-full cursor-none touch-none" />
    </GameShell>
  );
}
