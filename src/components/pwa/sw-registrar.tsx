"use client";

import { useEffect } from "react";

/**
 * Registers the service worker unconditionally. Installability (and Chrome's
 * "Install app" menu entry) depends on an active SW with a fetch handler —
 * this must never sit behind UI state like banner dismissal. Renders nothing.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined" || !window.isSecureContext) return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  return null;
}
