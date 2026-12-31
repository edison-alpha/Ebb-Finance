"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import type { RealPrices } from "@/lib/prices";

const EVERY = 600_000;

type Read = { prices: RealPrices | null; failed: boolean; retry: () => void };
const Ctx = createContext<Read>({ prices: null, failed: false, retry: () => {} });
export const usePrices = () => useContext(Ctx);

/** The real funds' prices, read once for the whole app and again every ten minutes. A failed read never hides an older answer. */
export function PricesProvider({ children }: { children: ReactNode }) {
  const [prices, setPrices] = useState<RealPrices | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setFailed(false);
    try {
      const answer = await fetch("/api/prices", { signal });
      if (!answer.ok) throw new Error(String(answer.status));
      setPrices(await answer.json());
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

  return <Ctx.Provider value={{ prices, failed, retry: () => void load() }}>{children}</Ctx.Provider>;
}
