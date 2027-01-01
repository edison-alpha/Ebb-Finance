"use client";

import { CheckIcon } from "@moebicon/pro/icons/check";
import { ChevronDownIcon } from "@moebicon/pro/icons/chevron-down";
import { CopyIcon } from "@moebicon/pro/icons/copy";
import { FaucetIcon } from "@moebicon/pro/icons/faucet";
import { PowerIcon } from "@moebicon/pro/icons/power";
import { SendIcon } from "@moebicon/pro/icons/send";
import { WalletIcon } from "@moebicon/pro/icons/wallet";
import Link from "next/link";
import { useRef, useState } from "react";
import { ActivityRows, useActivity } from "@/components/app/activity";
import { ConnectDialog } from "@/components/app/connect-dialog";
import { Drop } from "@/components/app/moves";
import { PayoutDialog } from "@/components/app/payout";
import { Action, Dialog, Skeleton } from "@/components/app/ui";
import { useDismiss } from "@/components/app/use-dismiss";
import { EbbMark } from "@/components/icons/brand";
import { TideRim } from "@/components/motion/tide-edge";
import { money } from "@/lib/app/model";
import { client, useEbb } from "@/lib/app/store";
import { connectors, shortAddress } from "@/lib/app/wallets";
import { useMedia } from "@/lib/use-media";

const act = "btn flex min-h-11 items-center justify-center gap-2 rounded-[13px] px-3 py-1.5 text-[14px] font-medium leading-tight transition-colors";

/** What moved last. */
function Recent({ onTrip, onClose }: { onTrip: (tx: string) => void; onClose: () => void }) {
  const items = useActivity();
  return (
    <section aria-label="Recent activity">
      <div className="flex min-h-11 items-center justify-between px-2 text-[13px]">
        <h2 className="text-muted">Recent activity</h2>
        <Link href="/claims" aria-label="View all activity" onClick={onClose} className="-mr-2 flex min-h-11 items-center px-2 font-medium text-link hover:text-text">View all</Link>
      </div>
      {items.length === 0 && <p className="px-2 pb-2 text-[13px] text-muted">Nothing yet. Your first sale or purchase shows up here.</p>}
      <ActivityRows items={items.slice(0, 3)} onTrip={onTrip} onClose={onClose} />
    </section>
  );
}

/** What opens from the account button once an account is connected: what it holds, what to do with it, what moved last. */
function Menu({ onSend, onTrip, onLeave, onClose }: { onSend: () => void; onTrip: (tx: string) => void; onLeave: () => void; onClose: () => void }) {
  const ebb = useEbb();
  const [copied, setCopied] = useState(false);
  const [asked, setAsked] = useState(false);
  // Kept from when it opened: it still fades out after a disconnect.
  const [{ name, address }] = useState({ name: ebb.wallet?.name, address: ebb.address! });
  const logo = connectors.find((c) => c.name === name)?.logo;
  const filled = asked && !ebb.opening && !ebb.problem;
  const [whole, cents] = money(ebb.worth + ebb.usdc).split(".");
  const refill = () => {
    setAsked(true);
    void ebb.fill();
  };

  return (
    <>
      {/* What the account holds floats on the tide, as in the window it was opened in. */}
      <div className="relative overflow-hidden px-4 pb-9 pt-2">
        <div className="flex items-center gap-2.5">
          {logo ? <img src={logo} alt="" width={28} height={28} className="size-7 rounded-full" /> : <EbbMark size={26} />}
          <button type="button" aria-label={copied ? undefined : "Copy address"} title={address} onClick={() => void navigator.clipboard.writeText(address).then(() => setCopied(true), () => {})} className="flex min-h-11 items-center gap-2 rounded-[8px] text-[14px] font-medium underline-offset-4 hover:underline">
            <span aria-live="polite">{copied ? "Address copied" : shortAddress(address)}</span>
            {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
          </button>
          <button type="button" aria-label="Disconnect" title="Disconnect" onClick={onLeave} className="-mr-2.5 ml-auto grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-paper hover:text-text">
            <PowerIcon size={18} />
          </button>
        </div>
        <p className="tabular pt-1.5 text-[30px] leading-none tracking-[-0.035em]">{ebb.counted ? <>${whole}<span className="text-muted">.{cents}</span></> : <Skeleton className="h-[0.8em] w-[5em]" />}</p>
        <p className="tabular pt-1.5 text-[13px] text-muted">{ebb.counted ? `${money(ebb.allShares, 0)} shares and ${money(ebb.usdc, 0)} USDC` : <Skeleton className="h-3 w-[180px]" />}</p>
        <TideRim calm className="h-6" />
      </div>

      <div className="flex flex-col gap-1 p-2 pt-1.5">
        <div className="grid auto-cols-fr grid-flow-col gap-2 px-1">
          {client.at.payout && (
            <button type="button" disabled={ebb.usdc <= 0} onClick={onSend} className={`${act} bg-brand text-white enabled:hover:bg-brand-hover disabled:opacity-45`}>
              <SendIcon size={18} variant="solid" /> Send
            </button>
          )}
          <button type="button" disabled={ebb.opening} onClick={refill} className={`${act} bg-paper enabled:hover:bg-raised disabled:opacity-70`}>
            {filled ? <CheckIcon size={18} className="shrink-0" /> : <FaucetIcon size={18} variant="solid" className="shrink-0" />}
            <span aria-live="polite">{ebb.step ?? (filled ? "Refilled" : ebb.empty ? "Add funds" : "Refill")}</span>
          </button>
        </div>
        <Recent onTrip={onTrip} onClose={onClose} />
      </div>
    </>
  );
}

/** Asks first, and says what stays behind. */
function LeaveDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ebb = useEbb();
  const name = ebb.wallet?.name;
  const waiting = ebb.orders.length;
  return (
    <Dialog open={open} onClose={onClose} title={name ? `Disconnect ${name}?` : "Disconnect this account?"}>
      <div className="flex flex-col gap-3 text-[15px] text-muted">
        <p>{name ? `Ebb can no longer ask ${name} to sign anything. To trade again, connect it again.` : "Its key stays in this browser. Pick Instant account again and you get the same account back."}</p>
        {waiting > 0 && <p className="text-text">{waiting === 1 ? "Your open order stays open" : `Your ${waiting} open orders stay open`} on Stellar and can still be filled. Cancel first if you don’t want that.</p>}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Action tone="paper" onClick={onClose}>Stay connected</Action>
        <Action onClick={() => { ebb.disconnect(); onClose(); }}>Disconnect</Action>
      </div>
    </Dialog>
  );
}

/** Opens the wallet window for a visitor, and a small menu for someone who is connected. */
export function AccountButton() {
  const ebb = useEbb();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  /** The window for sending, or for the payment with this transaction. */
  const [sending, setSending] = useState(false);
  const [trip, setTrip] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const menu = open && ebb.connected;

  useDismiss(box, menu, () => setOpen(false));

  const phone = useMedia("(max-width: 639.98px)");
  const inside = (
    <Menu
      onClose={() => setOpen(false)}
      onSend={() => { setOpen(false); setSending(true); }}
      onTrip={(tx) => { setOpen(false); setTrip(tx); }}
      onLeave={() => { setOpen(false); setLeaving(true); }}
    />
  );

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
      {phone ? (
        <Dialog open={menu} onClose={() => setOpen(false)} title="Your account">
          <div id="account-menu" className="-mx-4 -mb-4 -mt-3">{inside}</div>
        </Dialog>
      ) : (
        <Drop open={menu} from="right" id="account-menu" className="scroller z-40 max-h-[calc(100*var(--dvh)-172px)] lg:max-h-[calc(100*var(--dvh)-92px)] w-[min(316px,calc(100*var(--vw)-32px))] overflow-y-auto overscroll-contain !rounded-[20px]">
          {inside}
        </Drop>
      )}
      <PayoutDialog open={sending && ebb.connected} onClose={() => setSending(false)} />
      <PayoutDialog tx={trip ?? undefined} open={!!trip && ebb.connected} onClose={() => setTrip(null)} />
      <LeaveDialog open={leaving && ebb.connected} onClose={() => setLeaving(false)} />
      <ConnectDialog open={open && !ebb.connected} onClose={() => setOpen(false)} />
    </div>
  );
}
