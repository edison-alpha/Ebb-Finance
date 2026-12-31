import { useSyncExternalStore } from "react";

export type Toast = { id: number; tone: "good" | "bad"; text: string };

let current: Toast | null = null;
let count = 0;
const listeners = new Set<() => void>();
const set = (next: Toast | null) => {
  current = next;
  listeners.forEach((tell) => tell());
};

/** Says in a corner of the window how something ended. A new one takes the place of the last. */
export const toast = (tone: Toast["tone"], text: string) => set({ id: ++count, tone, text });
export const clearToast = () => set(null);

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
export const useToast = () => useSyncExternalStore(subscribe, () => current, () => null);
