"use client";

import { useSyncExternalStore } from "react";
import { TOUCH_QUERY } from "@/lib/touchEdge";

/** True on touch-first devices (phones, tablets), where keyboard shortcuts don't apply. */
export function useTouch() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(TOUCH_QUERY);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(TOUCH_QUERY).matches,
    () => false,
  );
}
