"use client";

import { useEffect, useRef, useState } from "react";
import { GameShell, ShellButton } from "@/components/GameShell";
import { useCanvas } from "@/lib/useCanvas";
import { usePointerStroke } from "@/lib/usePointerStroke";
import { GROUND_SURFACES, type Nozzle, NOZZLES, PowerWasherEngine, type Surface, type Tool } from "./engine";

const DONE_TITLES: Record<Surface, string> = {
  brick: "Bricks: spotless.",
  decking: "Decking: like new.",
  paving: "Paving: pristine.",
  car: "Car: showroom shine.",
};

const NOZZLE_LABELS: Record<Nozzle, string> = { small: "S", medium: "M", large: "L" };

const iconProps = {
  viewBox: "0 0 24 24",
  className: "size-5",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export default function PowerWasher() {
  return <WasherGame title="Power Washer" surfaces={GROUND_SURFACES} statsKey="washer" noun="surface" />;
}

type WasherGameProps = {
  title: string;
  surfaces: Surface[];
  statsKey: "washer" | "carwash";
  /** Used in "New surface" / "Next surface". */
  noun: string;
};

export function WasherGame({ title, surfaces, statsKey, noun }: WasherGameProps) {
  const [progress, setProgress] = useState(0);
  const [doneSurface, setDoneSurface] = useState<Surface | null>(null);
  const [nozzle, setNozzle] = useState<Nozzle>("medium");
  const [tool, setTool] = useState<Tool>("water");
  const engineRef = useRef<PowerWasherEngine | null>(null);

  const engine = () =>
    (engineRef.current ??= new PowerWasherEngine({ surfaces, statsKey, onProgress: setProgress, onComplete: setDoneSurface }));

  const canvasRef = useCanvas({
    onResize: (size) => engine().resize(size),
    onFrame: (ctx, dt) => engine().frame(ctx, dt),
  });

  const { release } = usePointerStroke(canvasRef, {
    spacing: 4,
    toggleKey: "Space",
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

  useEffect(() => engineRef.current?.setNozzle(nozzle), [nozzle]);
  useEffect(() => engineRef.current?.setTool(tool), [tool]);

  const nozzleIndex = NOZZLES.indexOf(nozzle);
  const stepNozzle = (delta: number) =>
    setNozzle((n) => NOZZLES[Math.min(NOZZLES.length - 1, Math.max(0, NOZZLES.indexOf(n) + delta))]);
  const toggleTool = () => setTool((t) => (t === "water" ? "soap" : "water"));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "[") stepNozzle(-1);
      else if (e.key === "]") stepNozzle(1);
      else if (e.key === "q" || e.key === "Q") toggleTool();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const next = () => {
    release();
    engine().newLevel();
    setDoneSurface(null);
  };

  return (
    <GameShell
      title={title}
      progress={progress}
      hint="Drag to spray (or tap Space). [ ] change nozzle, Q swaps water and soap. Heavy stains need soap to fully lift."
      onNew={next}
      newLabel={`New ${noun}`}
      completion={doneSurface ? { title: DONE_TITLES[doneSurface], subtitle: "Not a speck left.", action: `Next ${noun}` } : null}
      actions={
        <>
          <ShellButton onClick={toggleTool} label={tool === "water" ? "Water" : "Soap"}>
            {tool === "water" ? (
              <svg {...iconProps}>
                <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />
              </svg>
            ) : (
              <svg {...iconProps}>
                <circle cx="9" cy="14" r="5" />
                <circle cx="17" cy="8" r="3" />
                <circle cx="18" cy="17" r="2" />
              </svg>
            )}
          </ShellButton>
          <div className="flex items-center gap-1">
            <ShellButton onClick={() => stepNozzle(-1)} label="Smaller nozzle" iconOnly disabled={nozzleIndex === 0}>
              <svg {...iconProps}>
                <path d="M5 12h14" />
              </svg>
            </ShellButton>
            <div
              className="grid h-10 min-w-10 place-items-center rounded-full bg-white/85 px-3 font-mono text-sm font-semibold text-neutral-800 shadow-sm backdrop-blur"
              title={`Nozzle: ${nozzle}`}
            >
              {NOZZLE_LABELS[nozzle]}
            </div>
            <ShellButton onClick={() => stepNozzle(1)} label="Bigger nozzle" iconOnly disabled={nozzleIndex === NOZZLES.length - 1}>
              <svg {...iconProps}>
                <path d="M12 5v14M5 12h14" />
              </svg>
            </ShellButton>
          </div>
        </>
      }
    >
      <canvas ref={canvasRef} className="block h-full w-full cursor-none touch-none" />
    </GameShell>
  );
}
