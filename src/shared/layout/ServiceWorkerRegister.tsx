"use client";

import { useEffect } from "react";

/**
 * Registers /sw.js once the app mounts (PWA, 2026-12-02).
 * Registration is best-effort: browsers without service workers,
 * insecure contexts, or a failed fetch simply get no worker and the
 * app works exactly as before. Failures are never shown to the user.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* no worker — the app still works */
    });
  }, []);
  return null;
}
