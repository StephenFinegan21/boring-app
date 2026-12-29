"use client";

import { RefObject, useEffect, useRef } from "react";
import { isLeftEdgeTouch } from "@/lib/touchEdge";

export type Point = { x: number; y: number };

type Handlers = {
  /** Distance in CSS px between interpolated points. */
  spacing?: number;
  /** `KeyboardEvent.code` that toggles a hands-free stroke steered by the hovering mouse, e.g. "Space". */
  toggleKey?: string;
  onStart?: (p: Point) => void;
  /** `points` are evenly spaced along the drag; `current` is the raw pointer position. */
  onMove?: (points: Point[], current: Point) => void;
  onEnd?: () => void;
  onHover?: (p: Point) => void;
  onLeave?: () => void;
};

/**
 * Single-pointer drag tracking (mouse, pen, touch) with gap-free interpolation.
 * Returns `release`, which ends a key-toggled stroke if one is running.
 */
export function usePointerStroke(canvasRef: RefObject<HTMLCanvasElement | null>, handlers: Handlers) {
  const ref = useRef<Handlers>({});
  const releaseRef = useRef(() => {});

  useEffect(() => {
    ref.current = handlers;
  });

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    let activeId: number | null = null;
    let toggled = false;
    let last: Point | null = null;
    let hover: Point | null = null;

    const toPoint = (e: PointerEvent): Point => {
      const rect = el.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const stroke = (e: PointerEvent) => {
      if (!last) return;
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

    const endToggle = () => {
      if (!toggled) return;
      toggled = false;
      last = null;
      ref.current.onEnd?.();
    };
    releaseRef.current = endToggle;

    const onDown = (e: PointerEvent) => {
      if (activeId !== null || toggled) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      // On touch, refuse strokes that begin in the left-edge back-gesture zone.
      if (e.pointerType !== "mouse" && isLeftEdgeTouch(e.clientX)) {
        e.preventDefault();
        return;
      }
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
        if (e.pointerType !== "mouse") return;
        hover = toPoint(e);
        if (toggled) stroke(e);
        else ref.current.onHover?.(hover);
        return;
      }
      if (e.pointerId === activeId) stroke(e);
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      last = null;
      ref.current.onEnd?.();
      if (e.pointerType !== "mouse") ref.current.onLeave?.();
    };

    const onLeave = (e: PointerEvent) => {
      if (activeId === null && !toggled && e.pointerType === "mouse") ref.current.onLeave?.();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!ref.current.toggleKey || e.code !== ref.current.toggleKey) return;
      e.preventDefault();
      if (e.repeat || activeId !== null) return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (toggled) return endToggle();
      toggled = true;
      last = hover ?? { x: el.clientWidth / 2, y: el.clientHeight / 2 };
      ref.current.onStart?.(last);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (ref.current.toggleKey && e.code === ref.current.toggleKey) e.preventDefault();
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("pointerleave", onLeave);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", endToggle);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", endToggle);
    };
  }, [canvasRef]);

  return { release: () => releaseRef.current() };
}
