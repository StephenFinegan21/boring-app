"use client";

import { useEffect } from "react";

/**
 * Registers the offline service worker once on the client.
 * Uses updateViaCache: "none" so new deploys pick up a fresh sw.js promptly.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    // Skip registration during local `next dev` so HMR is not fighting the SW cache.
    if (process.env.NODE_ENV !== "production") {
      return;
    }

    const register = async () => {
      try {
        await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
      } catch (error) {
        console.warn("Service worker registration failed:", error);
      }
    };

    void register();
  }, []);

  return null;
}
