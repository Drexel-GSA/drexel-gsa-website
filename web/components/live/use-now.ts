"use client";

import { useSyncExternalStore } from "react";

const MINUTE = 60_000;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
const ping = () => listeners.forEach((l) => l());

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!timer) {
    timer = setInterval(ping, MINUTE);
    document.addEventListener("visibilitychange", ping);
    window.addEventListener("focus", ping);
  }
  return () => {
    listeners.delete(cb);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", ping);
      window.removeEventListener("focus", ping);
    }
  };
}

/** Current time rounded to the minute. Renders with the build time first, then the visitor's clock. */
export function useNow(builtAt: number) {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / MINUTE) * MINUTE,
    () => builtAt,
  );
}
