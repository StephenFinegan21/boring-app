"use client";

import { type RefObject, useEffect } from "react";

/**
 * On touch devices, keep the playable surface this far from the left screen edge
 * so cleaning drags are less likely to start a browser back-swipe.
 * Also respects the notch safe area via CSS `max()` with `env(safe-area-inset-left)`.
 * Keep in sync with `--touch-left-gap` in `app/globals.css`.
 */
export const TOUCH_LEFT_GAP_PX = 28;

/**
 * Ignore spray starts that begin within this many CSS pixels of the left screen
 * edge. Slightly under the visual gap so the blocked zone sits inside the
 * non-playable strip. Keep in sync with `--touch-left-block` in `app/globals.css`.
 */
export const TOUCH_LEFT_BLOCK_PX = 25;

/** Same media query as `useTouch` — phones and tablets, not desktop with a mouse. */
export const TOUCH_QUERY = "(hover: none) and (pointer: coarse)";

export function isTouchDevice(): boolean {
  return typeof window !== "undefined" && window.matchMedia(TOUCH_QUERY).matches;
}

/** True when a pointer/touch began in the left-edge back-gesture zone (screen coords). */
export function isLeftEdgeTouch(clientX: number): boolean {
  return clientX < TOUCH_LEFT_BLOCK_PX;
}

/** Resolved left inset for the play area (gap + safe-area), or 0 on desktop. */
export function playAreaLeftInset(root: HTMLElement): number {
  const play = root.querySelector(".game-play-area");
  if (play) {
    const pad = parseFloat(getComputedStyle(play).paddingLeft);
    if (Number.isFinite(pad) && pad > 0) return pad;
  }
  return isTouchDevice() ? TOUCH_LEFT_GAP_PX : 0;
}

/**
 * Non-passive `touchstart` guard: stops the browser claiming left-edge swipes
 * as back-navigation. Pair with a visual left gap so playable content never
 * sits under the blocked strip.
 */
export function useTouchEdgeGuard(rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const onTouchStart = (e: TouchEvent) => {
      if (!isTouchDevice()) return;
      const t = e.touches[0];
      if (!t) return;
      const inset = playAreaLeftInset(root);
      // Cover the whole non-playable strip (gap and safe-area), not only the 25px block.
      if (t.clientX >= Math.max(TOUCH_LEFT_BLOCK_PX, inset)) return;
      // Don't steal taps on the back button / dock — only suppress edge swipes on the play surface.
      const target = e.target as Element | null;
      if (target?.closest?.("a, button, [role='button'], [role='radio'], [role='switch'], input, textarea")) return;
      // Needed to suppress swipe-back on many mobile browsers; must be non-passive.
      e.preventDefault();
    };

    root.addEventListener("touchstart", onTouchStart, { passive: false });
    return () => root.removeEventListener("touchstart", onTouchStart);
  }, [rootRef]);
}
