"use client";

import { useEffect, useState } from "react";

/** The time, refreshed twice a minute or as often as asked. Null until the page runs in the browser. */
export function useNow(every = 30_000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}
