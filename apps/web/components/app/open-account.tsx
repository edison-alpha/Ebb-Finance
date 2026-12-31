"use client";

import { useState } from "react";
import { ConnectDialog } from "@/components/app/connect-dialog";
import { useEbb } from "@/lib/app/store";

/** The one step before trading: a wallet or an instant account, or testnet funds for a wallet that has none. */
export function OpenAccount({ className }: { className: string }) {
  const ebb = useEbb();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-busy={ebb.opening} aria-haspopup={ebb.empty ? undefined : "dialog"} disabled={!ebb.ready || ebb.opening} onClick={ebb.empty ? ebb.fill : () => setOpen(true)} className={className}>
        {ebb.step ?? (ebb.empty ? "Add testnet funds" : "Connect wallet")}
      </button>
      <ConnectDialog open={open && !ebb.connected} onClose={() => setOpen(false)} />
    </>
  );
}
