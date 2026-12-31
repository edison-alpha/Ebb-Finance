import { useSyncExternalStore } from "react";

/** How often to look for the internet again while it is away. */
const AGAIN = 3_000;

let online = true;
let looking: Promise<void> | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const set = (next: boolean) => {
  clearTimeout(timer);
  if (!next) timer = setTimeout(checkConnection, AGAIN);
  if (next === online) return;
  online = next;
  listeners.forEach((tell) => tell());
};

/** Asks our own site for a tiny file. A browser only knows whether there is a network, not whether the internet is behind it. */
export function checkConnection(): Promise<void> {
  looking ??= fetch(`/icons/ebb-mark.svg?${Date.now()}`, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(6_000) })
    // Any answer will do, also a refusal.
    .then(() => set(true), () => set(false))
    .finally(() => (looking = undefined));
  return looking;
}

const lost = () => set(false);
const back = () => void checkConnection();

function subscribe(tell: () => void) {
  if (!listeners.size) {
    addEventListener("offline", lost);
    addEventListener("online", back);
    if (!navigator.onLine) queueMicrotask(lost);
  }
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
    if (listeners.size) return;
    removeEventListener("offline", lost);
    removeEventListener("online", back);
    clearTimeout(timer);
  };
}

/** Whether this device can reach the internet. */
export const useOnline = () => useSyncExternalStore(subscribe, () => online, () => true);
