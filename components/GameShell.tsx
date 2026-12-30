"use client";

import Link from "next/link";
import { ReactNode, useEffect, useRef, useState } from "react";
import { type Ambience, AMBIENCES, setAmbience, setAmbienceActive, setMuted, unlockAudio, useAmbience, useMuted } from "@/lib/audio";
import { type BeforeAfterPair, shareOrDownloadBeforeAfter } from "@/lib/beforeAfter";
import { addSeconds, flushStats } from "@/lib/stats";
import { useTouchEdgeGuard } from "@/lib/touchEdge";
import { useTouch } from "@/lib/useTouch";

type Completion = {
  title: string;
  subtitle?: string;
  action: string;
  /** Quiet secondary action: share or download a before/after PNG. */
  beforeAfter?: BeforeAfterPair | null;
};

/** How long the finished surface is left uncovered before the completion card rises. */
const ADMIRE_MS = 1100;

type Props = {
  title: string;
  children: ReactNode;
  /** 0..1, or omit for games without a goal. */
  progress?: number;
  hint?: string;
  /** Shown instead of `hint` on touch devices, without keyboard shortcuts. */
  touchHint?: string;
  completion?: Completion | null;
  onNew?: () => void;
  newLabel?: string;
  actions?: ReactNode;
  /** Controls pinned to the bottom of the screen, hidden once the level is complete. */
  dock?: ReactNode;
};

export function GameShell({ title, children, progress, hint, touchHint, completion, onNew, newLabel = "New", actions, dock }: Props) {
  const touch = useTouch();
  const shownHint = touch && touchHint ? touchHint : hint;
  const [hintVisible, setHintVisible] = useState(Boolean(shownHint));
  const shellRef = useRef<HTMLDivElement>(null);
  useTouchEdgeGuard(shellRef);

  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) addSeconds(1);
    }, 1000);
    return () => {
      clearInterval(id);
      flushStats();
    };
  }, []);

  useEffect(() => {
    setAmbienceActive(true);
    return () => setAmbienceActive(false);
  }, []);

  useEffect(() => {
    const onKey = () => {
      unlockAudio();
      setHintVisible(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!hintVisible) return;
    const id = setTimeout(() => setHintVisible(false), 6000);
    return () => clearTimeout(id);
  }, [hintVisible]);

  const pct = progress === undefined ? null : Math.floor(Math.min(1, progress) * 100);

  return (
    <div
      ref={shellRef}
      className="game-shell fixed inset-0 overflow-hidden bg-neutral-900 select-none"
      onPointerDownCapture={() => {
        unlockAudio();
        setHintVisible(false);
      }}
    >
      {/* On touch, left padding keeps the canvas (and all dirt) clear of the back-swipe edge. */}
      <div className="game-play-area absolute inset-0">{children}</div>

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2 p-3 sm:p-4">
        <Link
          href="/"
          aria-label="Back to games"
          className="pointer-events-auto grid size-10 shrink-0 place-items-center rounded-full bg-white/85 text-neutral-800 shadow-sm backdrop-blur transition hover:bg-white active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <div className="pointer-events-auto min-w-0 truncate rounded-full bg-white/85 px-4 py-2 text-sm font-semibold text-neutral-800 shadow-sm backdrop-blur">
          {title}
        </div>
        {pct !== null && (
          <div className="pointer-events-auto shrink-0 rounded-full bg-white/85 px-3 py-2 font-mono text-sm tabular-nums text-neutral-700 shadow-sm backdrop-blur">
            {pct}%
          </div>
        )}
        <div className="flex-1" />
        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          {actions}
          {onNew && (
            <ShellButton onClick={onNew} label={newLabel}>
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5" />
              </svg>
            </ShellButton>
          )}
          <SoundMenu />
        </div>
      </header>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4">
        {shownHint && (
          <div
            className={`max-w-md rounded-2xl bg-black/55 px-5 py-2.5 text-center text-sm font-medium text-white backdrop-blur transition-opacity duration-700 ${hintVisible ? "opacity-100" : "opacity-0"} ${dock ? "" : "mb-7"}`}
          >
            {shownHint}
          </div>
        )}
        {dock && !completion && <div className="pointer-events-auto">{dock}</div>}
      </div>

      {completion && <CompletionLayer key={completion.title} completion={completion} onNew={onNew} />}
    </div>
  );
}

function CompletionLayer({ completion, onNew }: { completion: Completion; onNew?: () => void }) {
  const [phase, setPhase] = useState<"admire" | "card" | "hidden">("admire");
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setPhase((p) => (p === "admire" ? "card" : p)), ADMIRE_MS);
    return () => clearTimeout(id);
  }, []);

  const share = async () => {
    if (!completion.beforeAfter || sharing) return;
    setSharing(true);
    try {
      await shareOrDownloadBeforeAfter(completion.beforeAfter);
    } catch {
      // Encoding failures stay quiet — the card should stay calm.
    } finally {
      setSharing(false);
    }
  };

  if (phase === "admire") return null;

  if (phase === "hidden") {
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4">
        <button
          type="button"
          onClick={() => setPhase("card")}
          aria-label="Show summary"
          title="Show summary"
          className="animate-fade-up pointer-events-auto grid size-11 place-items-center rounded-full bg-white/85 text-neutral-800 shadow-sm backdrop-blur transition hover:bg-white active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 15l6-6 6 6" />
          </svg>
        </button>
        <button
          type="button"
          onClick={onNew}
          className="animate-fade-up pointer-events-auto h-11 rounded-full bg-neutral-900/90 px-5 text-sm font-semibold text-white shadow-sm backdrop-blur transition hover:bg-neutral-700 active:scale-[0.98]"
        >
          {completion.action}
        </button>
      </div>
    );
  }

  return (
    <div
      className="absolute inset-0 grid place-items-center bg-black/10 p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) setPhase("hidden");
      }}
    >
      <div className="animate-fade-up w-full max-w-xs rounded-3xl bg-white/95 p-6 text-center shadow-xl backdrop-blur">
        <p className="text-2xl font-semibold tracking-tight text-neutral-900">{completion.title}</p>
        {completion.subtitle && <p className="mt-1 text-sm text-neutral-500">{completion.subtitle}</p>}
        <button
          type="button"
          onClick={onNew}
          className="mt-5 w-full rounded-full bg-neutral-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-neutral-700 active:scale-[0.98]"
        >
          {completion.action}
        </button>
        {completion.beforeAfter && (
          <button
            type="button"
            onClick={share}
            disabled={sharing}
            className="mt-3 text-sm text-neutral-500 transition hover:text-neutral-800 disabled:opacity-50"
          >
            {sharing ? "Preparing…" : "Share before & after"}
          </button>
        )}
        <div className="mt-3 flex items-center justify-center gap-4 text-sm text-neutral-500">
          <button type="button" onClick={() => setPhase("hidden")} className="hover:text-neutral-800">
            Admire it
          </button>
          <span aria-hidden className="text-neutral-300">
            ·
          </span>
          <Link href="/" className="hover:text-neutral-800">
            Back to games
          </Link>
        </div>
      </div>
    </div>
  );
}

const AMBIENCE_LABELS: Record<Ambience, string> = { off: "Off", rain: "Rain", birds: "Birdsong" };

function SoundMenu() {
  const muted = useMuted();
  const ambience = useAmbience();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <ShellButton onClick={() => setOpen((o) => !o)} label="Sound" iconOnly expanded={open}>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 5L6 9H3v6h3l5 4V5z" />
          {muted ? <path d="M22 9l-6 6M16 9l6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
        </svg>
      </ShellButton>
      {open && (
        <div className="animate-fade-up absolute right-0 top-full mt-2 w-60 rounded-2xl bg-white/95 p-3 text-sm text-neutral-800 shadow-xl backdrop-blur">
          <button
            type="button"
            role="switch"
            aria-checked={!muted}
            onClick={() => setMuted(!muted)}
            className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 font-medium hover:bg-neutral-100"
          >
            Sound
            <span className={`relative h-6 w-10 rounded-full transition ${muted ? "bg-neutral-300" : "bg-neutral-900"}`}>
              <span className={`absolute top-1 size-4 rounded-full bg-white shadow transition-all ${muted ? "left-1" : "left-5"}`} />
            </span>
          </button>
          <p className="mt-2 px-2 text-xs font-medium text-neutral-500">Ambience</p>
          <div role="radiogroup" aria-label="Ambience" className={`mt-1.5 grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1 ${muted ? "opacity-50" : ""}`}>
            {AMBIENCES.map((a) => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={ambience === a}
                onClick={() => setAmbience(a)}
                className={`rounded-lg py-1.5 text-xs font-medium transition ${ambience === a ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500 hover:text-neutral-800"}`}
              >
                {AMBIENCE_LABELS[a]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ShellButton({
  onClick,
  label,
  children,
  iconOnly = false,
  disabled = false,
  expanded,
}: {
  onClick: () => void;
  label: string;
  children: ReactNode;
  iconOnly?: boolean;
  disabled?: boolean;
  expanded?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-expanded={expanded}
      title={label}
      className="flex h-10 items-center gap-2 rounded-full bg-white/85 px-2.5 text-sm font-medium text-neutral-800 shadow-sm backdrop-blur transition hover:bg-white active:scale-95 disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
      {!iconOnly && <span className="hidden pr-1 sm:inline">{label}</span>}
    </button>
  );
}
