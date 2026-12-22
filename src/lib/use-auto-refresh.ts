"use client";

import { useCallback, useEffect, useRef } from "react";
import { onForegroundPush } from "./push-client";

// Newly posted requests aren't broadcast to every driver or passenger.
export const REQUEST_LIST_FALLBACK_MS = 60_000;

// Firebase uses one foreground handler per Messaging instance. Share it
// between the persistent bell and whichever page is currently mounted.
const listeners = new Set<() => void>();
let stopMessaging: (() => void) | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    stopMessaging = onForegroundPush(() => {
      for (const notify of listeners) notify();
    });
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      stopMessaging?.();
      stopMessaging = undefined;
    }
  };
}

type Trigger = "initial" | "resume" | "push" | "fallback" | "manual";

/** Load once, refresh on changes and resume, and optionally check for missed events.
 * The returned function also serializes refreshes after local mutations. */
export function useAutoRefresh<T>(load: (trigger: Trigger) => Promise<T>, fallbackMs?: number) {
  const latest = useRef(load);
  const manual = useRef<() => Promise<T | undefined>>(async () => undefined);
  useEffect(() => {
    latest.current = load;
  }, [load]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: Promise<T | undefined> | undefined;
    let queued: Trigger | undefined;
    const active = () => !stopped && !document.hidden && navigator.onLine;

    async function run(trigger: Trigger): Promise<T | undefined> {
      try {
        // Coalesce bursts and let Strict Mode clean up before the first fetch.
        await Promise.resolve();
        let result: T | undefined;
        do {
          const reason: Trigger = queued ?? trigger;
          queued = undefined;
          if (stopped || (reason !== "manual" && !active())) break;
          result = await latest.current(reason);
        } while (queued);
        return result;
      } finally {
        pending = undefined;
        if (fallbackMs && active()) {
          timer = setTimeout(() => refresh("fallback"), fallbackMs);
        }
      }
    }

    function refresh(trigger: Trigger) {
      clearTimeout(timer);
      if (pending) {
        // A mutation or push during an older request needs one fresh read.
        if (queued !== "manual") queued = trigger;
      } else {
        pending = run(trigger);
      }
      return pending;
    }

    function resume() {
      clearTimeout(timer);
      if (active()) void refresh("resume");
    }

    manual.current = () => refresh("manual");
    const unsubscribe = subscribe(() => {
      if (active()) void refresh("push");
    });
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("offline", resume);
    void refresh("initial");
    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", resume);
    };
  }, [fallbackMs]);

  return useCallback(() => manual.current(), []);
}
