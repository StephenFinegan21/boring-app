"use client";

import { useEffect, useRef } from "react";

export type CanvasSize = { width: number; height: number; dpr: number };

export type Layer = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
};

type Options = {
  onResize?: (size: CanvasSize) => void;
  onFrame?: (ctx: CanvasRenderingContext2D, dt: number, size: CanvasSize) => void;
};

const MAX_DPR = 2;

/** Offscreen canvas in device pixels with a context scaled to CSS pixels. */
export function createLayer({ width, height, dpr }: CanvasSize): Layer {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { canvas, ctx };
}

/** New layer at the new size with the old contents stretched to fit. */
export function resizeLayer(old: Layer, size: CanvasSize): Layer {
  const next = createLayer(size);
  next.ctx.drawImage(old.canvas, 0, 0, size.width, size.height);
  return next;
}

/** DPR-aware canvas that fills its CSS box, with a requestAnimationFrame loop. */
export function useCanvas({ onResize, onFrame }: Options) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handlers = useRef<Options>({});

  useEffect(() => {
    handlers.current = { onResize, onFrame };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let size: CanvasSize = { width: 0, height: 0, dpr: 1 };

    const resize = (force = false) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      if (!force && width === size.width && height === size.height && dpr === size.dpr) return;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size = { width, height, dpr };
      handlers.current.onResize?.(size);
    };

    const observer = new ResizeObserver(() => resize());
    observer.observe(canvas);
    resize(true);

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      handlers.current.onFrame?.(ctx, dt, size);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  return canvasRef;
}
