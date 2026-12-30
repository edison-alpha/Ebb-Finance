"use client";

import { useEbb } from "@/lib/app/store";

/** The one step before trading: a demo account, or test money for a wallet that has none. */
export function OpenAccount({ className, to = "" }: { className: string; to?: string }) {
  const ebb = useEbb();
  const label = ebb.step ? ebb.step : ebb.empty ? "Get test money" : `Open demo account${to}`;
  return (
    <button type="button" aria-busy={ebb.opening} disabled={!ebb.ready || ebb.opening} onClick={ebb.empty ? ebb.fill : ebb.connect} className={className}>
      {label}
    </button>
  );
}
