"use client";

import { useEbb } from "@/lib/app/store";

/** The one step before trading: an instant account, or testnet funds for a wallet that has none. */
export function OpenAccount({ className, to = "" }: { className: string; to?: string }) {
  const ebb = useEbb();
  const label = ebb.step ? ebb.step : ebb.empty ? "Add testnet funds" : `Open account${to}`;
  return (
    <button type="button" aria-busy={ebb.opening} disabled={!ebb.ready || ebb.opening} onClick={ebb.empty ? ebb.fill : ebb.connect} className={className}>
      {label}
    </button>
  );
}
