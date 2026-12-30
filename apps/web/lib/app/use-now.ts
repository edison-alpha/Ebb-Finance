"use client";

import { useEffect, useState } from "react";

/** The time, refreshed twice a minute. Null until the page runs in the browser. */
export function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}
