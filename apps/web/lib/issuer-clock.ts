"use client";

import { useSyncExternalStore } from "react";

// The hours of our test funds: Monday to Friday, 09:00 to 17:00 WIB (UTC+7, no DST).
// No holidays: the hours in `nav_guard` only know days of the week, and the two have to agree.
const WIB = 7 * 3_600_000;
const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
const OPEN = 9;
const CLOSE = 17;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type IssuerClock = {
  open: boolean;
  /** Day and time of the next change, for example "Mon 09:00". */
  at: string;
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
  /** Whole seconds left, used to tick the clock hand. */
  left: number;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Monday 00:00 WIB of the week that holds `now`. */
export function weekStart(now: number) {
  const day = Math.floor((now + WIB) / DAY);
  return (day - ((day + 3) % 7)) * DAY - WIB;
}

export function issuerClock(now: number): IssuerClock {
  const local = now + WIB;
  const midnight = Math.floor(local / DAY) * DAY;
  const weekday = (offset: number) => new Date(midnight + offset * DAY).getUTCDay();
  const works = (offset: number) => weekday(offset) >= 1 && weekday(offset) <= 5;

  const open = works(0) && local >= midnight + OPEN * HOUR && local < midnight + CLOSE * HOUR;
  let target = midnight + CLOSE * HOUR;
  if (!open) {
    let offset = 0;
    while (!works(offset) || midnight + offset * DAY + OPEN * HOUR <= local) offset++;
    target = midnight + offset * DAY + OPEN * HOUR;
  }

  const left = Math.max(0, Math.ceil((target - local) / 1000));
  return {
    open,
    at: `${DAYS[new Date(target).getUTCDay()]} ${pad(open ? CLOSE : OPEN)}:00`,
    days: pad(Math.floor(left / 86_400)),
    hours: pad(Math.floor(left / 3600) % 24),
    minutes: pad(Math.floor(left / 60) % 60),
    seconds: pad(left % 60),
    left,
  };
}

let current: IssuerClock | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function tick() {
  const next = issuerClock(Date.now());
  if (current?.left === next.left && current.open === next.open) return;
  current = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    tick();
    timer = setInterval(tick, 200);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/** Null on the server and during hydration, because the time is not known yet. */
export const useIssuerClock = () =>
  useSyncExternalStore(
    subscribe,
    () => (current ??= issuerClock(Date.now())),
    () => null,
  );
