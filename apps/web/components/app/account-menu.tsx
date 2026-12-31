"use client";

import { CheckIcon } from "@moebicon/pro/icons/check";
import { ChevronDownIcon } from "@moebicon/pro/icons/chevron-down";
import { CopyIcon } from "@moebicon/pro/icons/copy";
import { LogoutIcon } from "@moebicon/pro/icons/logout";
import { FaucetIcon } from "@moebicon/pro/icons/faucet";
import { WalletIcon } from "@moebicon/pro/icons/wallet";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ConnectDialog } from "@/components/app/connect-dialog";
import { Action } from "@/components/app/ui";
import { useEbb } from "@/lib/app/store";
import { connectors, shortAddress } from "@/lib/app/wallets";

function Item({ icon, children, ...props }: { icon: ReactNode; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" {...props} className="flex min-h-11 w-full items-center gap-3 rounded-[12px] px-3 text-left text-[15px] text-text transition-colors enabled:hover:bg-paper disabled:text-muted">
      <span aria-hidden className="shrink-0 text-muted">{icon}</span>
      {children}
    </button>
  );
}

/** What hangs under the account button once an account is connected. */
function Menu({ onClose }: { onClose: () => void }) {
  const ebb = useEbb();
  const [copied, setCopied] = useState(false);
  const [asked, setAsked] = useState(false);
  const logo = connectors.find((c) => c.name === ebb.wallet?.name)?.logo;
  const filled = asked && !ebb.opening && !ebb.problem;
  const refill = () => {
    setAsked(true);
    void ebb.fill();
  };

  return (
    <div id="account-menu" className="absolute right-0 top-full z-40 mt-2 w-[264px] rounded-[18px] border border-line bg-white p-1.5 shadow-[0_12px_32px_#0b0a1f24]">
      <div className="flex items-center gap-3 px-3 pb-2.5 pt-2">
        {logo ? <img src={logo} alt="" width={32} height={32} className="size-8 rounded-[10px]" /> : <WalletIcon size={22} variant="solid" className="text-brand" />}
        <p className="min-w-0 leading-tight">
          <span className="block text-[15px] font-medium text-text">{ebb.wallet?.name ?? "Instant account"}</span>
          <span className="block pt-0.5 text-[13px] text-muted">{shortAddress(ebb.address!)}</span>
        </p>
      </div>
      <div className="border-t border-line pt-1.5">
        <Item icon={copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />} onClick={() => void navigator.clipboard.writeText(ebb.address!).then(() => setCopied(true), () => {})}>
          <span aria-live="polite">{copied ? "Address copied" : "Copy address"}</span>
        </Item>
        <Item icon={filled ? <CheckIcon size={18} /> : <FaucetIcon size={18} />} disabled={ebb.opening} onClick={refill}>
          <span aria-live="polite">{ebb.step ?? (filled ? "Balance refilled" : ebb.empty ? "Add testnet funds" : "Refill balance")}</span>
        </Item>
        <Item icon={<LogoutIcon size={18} />} onClick={() => { ebb.disconnect(); onClose(); }}>Disconnect</Item>
      </div>
    </div>
  );
}

/** Opens the wallet window for a visitor, and a small menu for someone who is connected. */
export function AccountButton() {
  const ebb = useEbb();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menu = open && ebb.connected;

  useEffect(() => {
    if (!menu) return;
    const outside = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);

  return (
    <div ref={box} className="relative">
      <Action
        tone={ebb.connected ? "paper" : "brand"}
        aria-expanded={ebb.connected ? menu : undefined}
        aria-controls={menu ? "account-menu" : undefined}
        aria-haspopup={ebb.connected ? undefined : "dialog"}
        onClick={() => setOpen(!open)}
        disabled={!ebb.ready || (ebb.opening && !ebb.connected)}
        className="!min-h-11 !gap-2 !rounded-[13px] !px-3.5 !text-[14px]"
      >
        <WalletIcon size={18} variant="solid" animate="press" className={ebb.wallet ? "max-sm:hidden" : undefined} />
        <span className="whitespace-nowrap">{ebb.opening ? "Setting up…" : !ebb.connected ? "Connect" : ebb.wallet ? shortAddress(ebb.wallet.address) : "Account"}</span>
        {ebb.connected && <ChevronDownIcon size={16} className={`transition-transform ${menu ? "rotate-180" : ""}`} />}
      </Action>
      {menu && <Menu onClose={() => setOpen(false)} />}
      <ConnectDialog open={open && !ebb.connected} onClose={() => setOpen(false)} />
    </div>
  );
}
