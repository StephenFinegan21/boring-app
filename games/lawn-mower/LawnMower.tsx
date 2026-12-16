"use client";

import { useEffect, useRef, useState } from "react";
import { GameShell } from "@/components/GameShell";
import { useCanvas } from "@/lib/useCanvas";
import { usePointerStroke } from "@/lib/usePointerStroke";
import { LawnMowerEngine } from "./engine";

export default function LawnMower() {
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const engineRef = useRef<LawnMowerEngine | null>(null);

  const engine = () => (engineRef.current ??= new LawnMowerEngine({ onProgress: setProgress, onComplete: () => setDone(true) }));

  const canvasRef = useCanvas({
    onResize: (size) => engine().resize(size),
    onFrame: (ctx, dt) => engine().frame(ctx, dt),
  });

  usePointerStroke(canvasRef, {
    spacing: 5,
    onStart: (p) => engine().start(p),
    onMove: (points, current) => engine().move(points, current),
    onEnd: () => engine().end(),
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
    setDone(false);
  };

  return (
    <GameShell
      title="Lawn Mower"
      progress={progress}
      hint="Drag to mow. Go back and forth for stripes."
      onNew={next}
      newLabel="New lawn"
      completion={done ? { title: "Lawn: immaculate.", subtitle: "Stripes you could set a watch by.", action: "Next lawn" } : null}
    >
      <canvas ref={canvasRef} className="block h-full w-full cursor-grab touch-none active:cursor-grabbing" />
    </GameShell>
  );
}
