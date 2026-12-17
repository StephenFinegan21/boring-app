"use client";

import Link from "next/link";
import { ReactNode, useEffect, useState } from "react";
import { setMuted, unlockAudio, useMuted } from "@/lib/audio";
import { addSeconds, flushStats } from "@/lib/stats";

type Completion = { title: string; subtitle?: string; action: string };

type Props = {
  title: string;
  children: ReactNode;
  /** 0..1, or omit for games without a goal. */
  progress?: number;
  hint?: string;
  completion?: Completion | null;
  onNew?: () => void;
  newLabel?: string;
  actions?: ReactNode;
};

export function GameShell({ title, children, progress, hint, completion, onNew, newLabel = "New", actions }: Props) {
  const muted = useMuted();
  const [hintVisible, setHintVisible] = useState(Boolean(hint));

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
      className="fixed inset-0 overflow-hidden bg-neutral-900 select-none"
      onPointerDownCapture={() => {
        unlockAudio();
        setHintVisible(false);
      }}
    >
      <div className="absolute inset-0">{children}</div>

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2 p-3 sm:p-4">
        <Link
          href="/"
          aria-label="Back to games"
          className="pointer-events-auto grid size-10 place-items-center rounded-full bg-white/85 text-neutral-800 shadow-sm backdrop-blur transition hover:bg-white active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <div className="pointer-events-auto rounded-full bg-white/85 px-4 py-2 text-sm font-semibold text-neutral-800 shadow-sm backdrop-blur">
          {title}
        </div>
        {pct !== null && (
          <div className="pointer-events-auto rounded-full bg-white/85 px-3 py-2 font-mono text-sm tabular-nums text-neutral-700 shadow-sm backdrop-blur">
            {pct}%
          </div>
        )}
        <div className="flex-1" />
        <div className="pointer-events-auto flex items-center gap-2">
          {actions}
          {onNew && (
            <ShellButton onClick={onNew} label={newLabel}>
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5" />
              </svg>
            </ShellButton>
          )}
          <ShellButton onClick={() => setMuted(!muted)} label={muted ? "Unmute" : "Mute"} iconOnly>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H3v6h3l5 4V5z" />
              {muted ? <path d="M22 9l-6 6M16 9l6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
            </svg>
          </ShellButton>
        </div>
      </header>

      {hint && (
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-10 flex justify-center transition-opacity duration-700 ${hintVisible ? "opacity-100" : "opacity-0"}`}
        >
          <div className="rounded-full bg-black/55 px-5 py-2.5 text-sm font-medium text-white backdrop-blur">{hint}</div>
        </div>
      )}

      {completion && (
        <div className="absolute inset-0 grid place-items-center bg-black/10 p-6">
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
            <Link href="/" className="mt-3 inline-block text-sm text-neutral-500 hover:text-neutral-800">
              Back to games
            </Link>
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
}: {
  onClick: () => void;
  label: string;
  children: ReactNode;
  iconOnly?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-10 items-center gap-2 rounded-full bg-white/85 px-2.5 text-sm font-medium text-neutral-800 shadow-sm backdrop-blur transition hover:bg-white active:scale-95 disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
      {!iconOnly && <span className="hidden pr-1 sm:inline">{label}</span>}
    </button>
  );
}
