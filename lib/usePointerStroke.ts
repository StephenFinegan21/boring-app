"use client";

import { RefObject, useEffect, useRef } from "react";

export type Point = { x: number; y: number };

type Handlers = {
  /** Distance in CSS px between interpolated points. */
  spacing?: number;
  onStart?: (p: Point) => void;
  /** `points` are evenly spaced along the drag; `current` is the raw pointer position. */
  onMove?: (points: Point[], current: Point) => void;
  onEnd?: () => void;
  onHover?: (p: Point) => void;
  onLeave?: () => void;
};

/** Single-pointer drag tracking (mouse, pen, touch) with gap-free interpolation. */
export function usePointerStroke(canvasRef: RefObject<HTMLCanvasElement | null>, handlers: Handlers) {
  const ref = useRef<Handlers>({});

  useEffect(() => {
    ref.current = handlers;
  });

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    let activeId: number | null = null;
    let last: Point | null = null;

    const toPoint = (e: PointerEvent): Point => {
      const rect = el.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onDown = (e: PointerEvent) => {
      if (activeId !== null) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      activeId = e.pointerId;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
      last = toPoint(e);
      ref.current.onStart?.(last);
    };

    const onMove = (e: PointerEvent) => {
      if (activeId === null) {
        if (e.pointerType === "mouse") ref.current.onHover?.(toPoint(e));
        return;
      }
      if (e.pointerId !== activeId || !last) return;
      const spacing = ref.current.spacing ?? 4;
      const coalesced = e.getCoalescedEvents?.() ?? [];
      const events = coalesced.length ? coalesced : [e];
      const points: Point[] = [];
      let current = last;
      for (const ce of events) {
        current = toPoint(ce);
        const dx = current.x - last.x;
        const dy = current.y - last.y;
        const dist = Math.hypot(dx, dy);
        const steps = Math.floor(dist / spacing);
        for (let i = 1; i <= steps; i++) {
          const t = (i * spacing) / dist;
          points.push({ x: last.x + dx * t, y: last.y + dy * t });
        }
        if (steps > 0) last = points[points.length - 1];
      }
      ref.current.onMove?.(points, current);
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      last = null;
      ref.current.onEnd?.();
      if (e.pointerType !== "mouse") ref.current.onLeave?.();
    };

    const onLeave = (e: PointerEvent) => {
      if (activeId === null && e.pointerType === "mouse") ref.current.onLeave?.();
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [canvasRef]);
}
