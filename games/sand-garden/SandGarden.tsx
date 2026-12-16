"use client";

import { useEffect, useRef, useState } from "react";
import { GameShell, ShellButton } from "@/components/GameShell";
import { useCanvas } from "@/lib/useCanvas";
import { usePointerStroke } from "@/lib/usePointerStroke";
import { SandGardenEngine } from "./engine";

const MAX_STONES = 8;

export default function SandGarden() {
  const [stones, setStones] = useState(0);
  const engineRef = useRef<SandGardenEngine | null>(null);

  const engine = () => (engineRef.current ??= new SandGardenEngine({ onStonesChange: setStones }));

  const canvasRef = useCanvas({
    onResize: (size) => engine().resize(size),
    onFrame: (ctx, dt) => engine().frame(ctx, dt),
  });

  usePointerStroke(canvasRef, {
    spacing: 3,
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

  return (
    <GameShell
      title="Zen Sand Garden"
      hint="Drag to rake. Add a stone, then rake around it."
      actions={
        <>
          {stones < MAX_STONES && (
            <ShellButton onClick={() => engine().addStone()} label="Add stone">
              <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
                <ellipse cx="12" cy="13" rx="8" ry="6" />
              </svg>
            </ShellButton>
          )}
          <ShellButton onClick={() => engine().smooth()} label="Smooth">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
              <path d="M3 8c3-2 6 2 9 0s6-2 9 0M3 16c3-2 6 2 9 0s6-2 9 0" />
            </svg>
          </ShellButton>
        </>
      }
    >
      <canvas ref={canvasRef} className="block h-full w-full cursor-crosshair touch-none" />
    </GameShell>
  );
}
