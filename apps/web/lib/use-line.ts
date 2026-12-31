"use client";

import type { FundLine } from "@ebb/sdk/orders";
import { useCallback, useEffect, useState } from "react";

const EVERY = 120_000;

/** Who waits for BENJI on the main network, read again every two minutes. A failed read never hides an older answer. */
export function useLine() {
  const [line, setLine] = useState<FundLine | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setFailed(false);
    try {
      const answer = await fetch("/api/orders", { signal });
      if (!answer.ok) throw new Error(String(answer.status));
      setLine(await answer.json());
    } catch {
      if (!signal?.aborted) setFailed(true);
    }
  }, []);

  useEffect(() => {
    const stop = new AbortController();
    void load(stop.signal);
    const id = setInterval(() => void load(stop.signal), EVERY);
    return () => {
      stop.abort();
      clearInterval(id);
    };
  }, [load]);

  return { line, failed, retry: () => void load() };
}

export const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
export const isAre = (n: number) => (n === 1 ? "is" : "are");
