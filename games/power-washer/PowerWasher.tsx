"use client";

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GameShell } from "@/components/GameShell";
import type { GameStatsKey } from "@/lib/stats";
import { useCanvas } from "@/lib/useCanvas";
import { usePointerStroke } from "@/lib/usePointerStroke";
import { GROUND_SURFACES, type Nozzle, NOZZLES, PowerWasherEngine, type Surface, type Tool } from "./engine";

const DONE: Record<Surface, { title: string; subtitle: string }> = {
  brick: { title: "Bricks: spotless.", subtitle: "Not a speck left." },
  decking: { title: "Decking: like new.", subtitle: "Not a speck left." },
  paving: { title: "Paving: pristine.", subtitle: "Not a speck left." },
  car: { title: "Car: showroom shine.", subtitle: "Not a speck left." },
  chalk: { title: "Pavement: blank slate.", subtitle: "Ready for tomorrow's masterpieces." },
  window: { title: "Window: crystal clear.", subtitle: "Not a streak in sight." },
};

const TOOL_LABELS: Record<Tool, string> = { water: "Water", soap: "Soap", squeegee: "Squeegee" };

const DEFAULT_HINT =
  "Drag to spray (or tap Space). [ ] change nozzle, Q swaps water and soap. Heavy stains need soap to fully lift.";
const DEFAULT_TOUCH_HINT = "Drag to spray. Heavy stains need soap to fully lift: pick Soap below, then rinse with Water.";

const NOZZLE_LABELS: Record<Nozzle, string> = { small: "S", medium: "M", large: "L" };
const NOZZLE_NAMES: Record<Nozzle, string> = { small: "Small nozzle", medium: "Medium nozzle", large: "Large nozzle" };
const NOZZLE_DOT: Record<Nozzle, number> = { small: 5, medium: 9, large: 13 };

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
  statsKey: GameStatsKey;
  /** Used in "New surface" / "Next surface". */
  noun: string;
  /** Offer the soap tool. */
  soap?: boolean;
  /** Offer the squeegee, for surfaces that must be wiped dry to finish. */
  squeegee?: boolean;
  hint?: string;
  /** Hint for touch devices, which have no keyboard shortcuts. */
  touchHint?: string;
};

export function WasherGame({
  title,
  surfaces,
  statsKey,
  noun,
  soap = true,
  squeegee = false,
  hint = DEFAULT_HINT,
  touchHint = DEFAULT_TOUCH_HINT,
}: WasherGameProps) {
  const [progress, setProgress] = useState(0);
  const [doneSurface, setDoneSurface] = useState<Surface | null>(null);
  const [beforeAfter, setBeforeAfter] = useState<ReturnType<PowerWasherEngine["getBeforeAfter"]>>(null);
  const [nozzle, setNozzle] = useState<Nozzle>("medium");
  const [tool, setTool] = useState<Tool>("water");
  const [spraying, setSpraying] = useState(false);
  const engineRef = useRef<PowerWasherEngine | null>(null);

  const onComplete = useCallback((surface: Surface) => {
    setBeforeAfter(engineRef.current?.getBeforeAfter() ?? null);
    setDoneSurface(surface);
  }, []);

  const engine = () =>
    (engineRef.current ??= new PowerWasherEngine({ surfaces, statsKey, onProgress: setProgress, onComplete }));

  const canvasRef = useCanvas({
    onResize: (size) => engine().resize(size),
    onFrame: (ctx, dt) => engine().frame(ctx, dt),
  });

  const { release } = usePointerStroke(canvasRef, {
    spacing: 4,
    toggleKey: "Space",
    onStart: (p) => {
      engine().start(p);
      setSpraying(true);
    },
    onMove: (points, current) => engine().move(points, current),
    onEnd: () => {
      engine().end();
      setSpraying(false);
    },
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

  // Localhost-only hook so verification can skip a full wash.
  useEffect(() => {
    if (typeof window === "undefined" || window.location.hostname !== "localhost") return;
    const api = { forceComplete: () => engineRef.current?.forceComplete() };
    (window as unknown as { __boring?: typeof api }).__boring = api;
    return () => {
      delete (window as unknown as { __boring?: typeof api }).__boring;
    };
  }, []);

  useEffect(() => engineRef.current?.setNozzle(nozzle), [nozzle]);
  useEffect(() => engineRef.current?.setTool(tool), [tool]);

  const stepNozzle = (delta: number) =>
    setNozzle((n) => NOZZLES[Math.min(NOZZLES.length - 1, Math.max(0, NOZZLES.indexOf(n) + delta))]);
  const tools = useMemo<Tool[]>(
    () => ["water", ...(soap ? (["soap"] as const) : []), ...(squeegee ? (["squeegee"] as const) : [])],
    [soap, squeegee],
  );
  const cycleTool = useCallback(() => setTool((t) => tools[(tools.indexOf(t) + 1) % tools.length]), [tools]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const picked = tools[Number(e.key) - 1];
      if (e.key === "[") stepNozzle(-1);
      else if (e.key === "]") stepNozzle(1);
      else if (tools.length > 1 && (e.key === "q" || e.key === "Q")) cycleTool();
      else if (tools.length > 1 && picked) setTool(picked);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tools, cycleTool]);

  const next = () => {
    release();
    setSpraying(false);
    engine().newLevel();
    setDoneSurface(null);
    setBeforeAfter(null);
  };

  return (
    <GameShell
      title={title}
      progress={progress}
      hint={hint}
      touchHint={touchHint}
      onNew={next}
      newLabel={`New ${noun}`}
      completion={doneSurface ? { ...DONE[doneSurface], action: `Next ${noun}`, beforeAfter } : null}
      dock={
        <div
          className={`flex items-center gap-1.5 rounded-full bg-white/85 p-1.5 shadow-sm backdrop-blur transition-opacity duration-300 ${spraying ? "opacity-40" : ""}`}
        >
          {tools.length > 1 && (
            <>
              <div role="radiogroup" aria-label="Tool" className="flex items-center gap-1">
                {tools.map((t, i) => (
                  <DockButton key={t} active={tool === t} onClick={() => setTool(t)} label={TOOL_LABELS[t]} title={`${TOOL_LABELS[t]} (${i + 1})`}>
                    <ToolIcon tool={t} />
                  </DockButton>
                ))}
              </div>
              <div aria-hidden className="mx-0.5 h-7 w-px bg-neutral-300" />
            </>
          )}
          <div role="radiogroup" aria-label="Nozzle size" className="flex items-center gap-1">
            {NOZZLES.map((n) => (
              <DockButton
                key={n}
                active={nozzle === n}
                onClick={() => setNozzle(n)}
                label={NOZZLE_LABELS[n]}
                ariaLabel={NOZZLE_NAMES[n]}
                title={`${NOZZLE_NAMES[n]} ([ ])`}
                compact
              >
                <span className="grid size-5 place-items-center">
                  <span className="rounded-full bg-current" style={{ width: NOZZLE_DOT[n], height: NOZZLE_DOT[n] }} />
                </span>
              </DockButton>
            ))}
          </div>
        </div>
      }
    >
      <canvas ref={canvasRef} className="block h-full w-full cursor-none touch-none" />
    </GameShell>
  );
}

function DockButton({
  active,
  onClick,
  label,
  ariaLabel,
  title,
  compact = false,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  ariaLabel?: string;
  title: string;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={ariaLabel ?? label}
      title={title}
      onClick={onClick}
      className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] leading-none font-semibold transition active:scale-95 sm:h-10 sm:flex-row sm:gap-1.5 sm:text-sm ${
        compact ? "w-11 sm:w-auto sm:px-3" : "min-w-14 px-2 sm:px-3.5"
      } ${active ? "bg-neutral-900 text-white shadow-sm" : "text-neutral-700 hover:bg-white"}`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}

function ToolIcon({ tool }: { tool: Tool }) {
  if (tool === "water") {
    return (
      <svg {...iconProps}>
        <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />
      </svg>
    );
  }
  if (tool === "soap") {
    return (
      <svg {...iconProps}>
        <circle cx="9" cy="14" r="5" />
        <circle cx="17" cy="8" r="3" />
        <circle cx="18" cy="17" r="2" />
      </svg>
    );
  }
  return (
    <svg {...iconProps}>
      <rect x="3" y="4" width="18" height="5" rx="1.5" />
      <path d="M12 9v11" />
    </svg>
  );
}
