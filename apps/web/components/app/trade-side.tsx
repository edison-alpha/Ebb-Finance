"use client";

import { ORDER_DAYS, type OrderDays } from "@ebb/sdk";
import { SettingsIcon } from "@moebicon/pro/icons/settings";
import { SwapVerticalIcon } from "@moebicon/pro/icons/swap-vertical";
import { motion } from "motion/react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef } from "react";
import { orderDays } from "@/components/app/book";
import { Drop, ease, Fresh, Pill } from "@/components/app/moves";
import { Prices } from "@/components/app/real-price";
import { amountSize, Dialog, More, Segmented, Skeleton } from "@/components/app/ui";
import { useDismiss } from "@/components/app/use-dismiss";
import { priceText } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { useMedia } from "@/lib/use-media";
import { usePrices } from "@/lib/use-prices";

export type Side = "sell" | "buy";
export type Control = "tabs" | "flip";
export type Slip = "0.05" | "0.1" | "0.5";

export type Trading = {
  /** One amount for both sides: shares to sell, or USDC to spend. */
  text: string;
  setText: (text: string) => void;
  side: Side;
  /** Turns the form around, and remembers what was pressed, so the keyboard stays there. */
  turn: (to: Side, by: Control) => void;
  pressed: Control | null;
  /** How far the payout may fall before a sale is cancelled, in percent. */
  slip: Slip;
  setSlip: (slip: Slip) => void;
  /** How long a new order stays open. */
  days: OrderDays;
  setDays: (days: OrderDays) => void;
  settings: boolean;
  setSettings: (open: boolean) => void;
};

/** Keeps the focus on the control that turned the form, which is a new element on the other side. */
function useStay(t: Trading, me: Control) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (t.pressed === me) ref.current?.focus({ preventScroll: true });
    // Once, when the other side appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ref;
}

function SideTabs({ t }: { t: Trading }) {
  const ref = useStay(t, "tabs");
  return (
    <div role="group" aria-label="Sell or buy" className="flex gap-1">
      {(["sell", "buy"] as const).map((side) => {
        const on = t.side === side;
        return (
          <button
            key={side}
            ref={on ? ref : undefined}
            type="button"
            aria-pressed={on}
            onClick={() => !on && t.turn(side, "tabs")}
            className={`relative isolate min-h-11 rounded-full px-4.5 text-[16px] font-medium transition-colors ${on ? "text-text" : "text-muted hover:text-text"}`}
          >
            {on && <Pill id="side" radius={22} className="bg-raised" />}
            {side === "sell" ? "Sell" : "Buy"}
          </button>
        );
      })}
    </div>
  );
}

function Setting({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-[15px] font-medium leading-tight">{title}</h3>
      {children}
      <p className="text-[13px] leading-snug text-muted">{body}</p>
    </div>
  );
}

/** Drops down under the gear, or comes up as a sheet on a phone. Every choice counts at once, so there is nothing to confirm. */
function Settings({ t }: { t: Trading }) {
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useDismiss(box, t.settings, () => t.setSettings(false));
  // It can also be opened from the bottom of the card, so go to it.
  useEffect(() => {
    if (t.settings) panel.current?.focus();
  }, [t.settings]);
  const phone = useMedia("(max-width: 639.98px)");
  const choices = (
    <>
      <Setting title="Price protection" body="A sale is cancelled if the payout falls by more than this before it settles.">
        <Segmented label="Price protection" value={t.slip} onChange={t.setSlip} options={[{ value: "0.05", label: "0.05%" }, { value: "0.1", label: "0.1%" }, { value: "0.5", label: "0.5%" }]} />
      </Setting>
      <Setting title="Order stays open for" body="An order that waits ends by itself after this. You can cancel it at any time.">
        <Segmented label="Order stays open for" value={String(t.days)} onChange={(v) => t.setDays(Number(v) as OrderDays)} options={ORDER_DAYS.map((d) => ({ value: String(d), label: orderDays(d) }))} />
      </Setting>
    </>
  );
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label="Trade settings" title="Trade settings" aria-expanded={t.settings} aria-controls={t.settings ? "trade-settings" : undefined} onClick={() => t.setSettings(!t.settings)} className={`grid size-11 place-items-center rounded-full transition-colors hover:bg-raised hover:text-text ${t.settings ? "bg-raised text-text" : "text-muted"}`}>
        <motion.span animate={{ rotate: t.settings ? 90 : 0 }} transition={{ duration: 0.35, ease }}><SettingsIcon size={22} /></motion.span>
      </button>
      {phone ? (
        <Dialog open={t.settings} onClose={() => t.setSettings(false)} title="Trade settings">
          <div id="trade-settings" className="flex flex-col gap-5">{choices}</div>
        </Dialog>
      ) : (
        <Drop open={t.settings} from="right" ref={panel} id="trade-settings" role="group" aria-label="Trade settings" tabIndex={-1} className="z-20 flex w-[min(340px,calc(100vw-32px))] flex-col gap-5 p-4 !outline-none">
          {choices}
        </Drop>
      )}
    </div>
  );
}

/** What one share costs at full price, with the real fund's chart one tap away. */
export function PriceOf() {
  const ebb = useEbb();
  const { code } = ebb.fund;
  const price = usePrices().prices?.funds[code];
  return (
    <More label={`1 ${code}, full price`} value={ebb.loaded ? priceText(ebb.nav) : <Skeleton className="h-3.5 w-16" />}>
      {price && <Prices key={code} price={price} />}
      <Link href={`/fund/${code}`} className="flex min-h-11 items-center text-[14px] font-medium text-link hover:underline">All about {code}</Link>
    </More>
  );
}

/** The one thing to press, as wide and as round as the boxes above it. */
export const mainButton = "!min-h-[58px] !rounded-[20px] !text-[17px]";

/** The trade in the middle of the page: loose boxes, with the two sides and the settings above them. */
export function TradeCard({ t, children, below }: { t: Trading; children: ReactNode; below?: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-col gap-5">
      <h1 className="sr-only">{t.side === "sell" ? "Sell fund shares" : "Buy fund shares"}</h1>
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <SideTabs t={t} />
          <Settings t={t} />
        </div>
        <section aria-label="Trade" className="flex flex-col gap-1">{children}</section>
      </div>
      {below}
    </div>
  );
}

/** The button between the two amounts. */
export function Flip({ t }: { t: Trading }) {
  const ref = useStay(t, "flip");
  const other = t.side === "sell" ? "buy" : "sell";
  const label = `Switch to ${other === "buy" ? "buying" : "selling"}`;
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      onClick={() => t.turn(other, "flip")}
      className="relative z-10 -my-[26px] grid size-12 place-items-center self-center rounded-[16px] border-4 border-ink bg-paper text-text transition-[background-color,scale] hover:bg-raised active:scale-90"
    >
      <motion.span initial={t.pressed === "flip" ? { rotate: -180 } : false} animate={{ rotate: 0 }} transition={{ duration: 0.45, ease }}><SwapVerticalIcon size={20} strokeWidth={2.2} /></motion.span>
    </button>
  );
}

/** The two boxes trade places when the form turns: each comes in from where the other stood. */
export const Swapped = ({ t, from, children }: { t: Trading; from: "above" | "below"; children: ReactNode }) => (
  <motion.div initial={t.pressed ? { y: from === "below" ? 56 : -56, opacity: 0.2 } : false} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.4, ease }}>
    {children}
  </motion.div>
);

/** What comes out of the trade. Filled, where the box to type in is outlined. */
/** What comes out. Null stands for a figure that is still being worked out. */
export function OutBox({ label, corner, amount, worth, dim, token }: { label: string; corner?: ReactNode; amount: string | null; worth: string | null; dim: boolean; token: ReactNode }) {
  return (
    <div className="rounded-[20px] bg-paper p-4 sm:p-5">
      <p className="min-h-6 text-[14px] text-muted">{label}</p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
        <span aria-live="polite" className={`tabular min-w-0 truncate ${amountSize(amount ?? "")} tracking-[-0.035em] ${dim ? "text-muted/50" : ""}`}>{amount === null ? <Skeleton className="h-[0.8em] w-32" /> : <Fresh text={amount} className="truncate" />}</span>
        {token}
      </div>
      <div className="tabular mt-1 flex min-h-6 items-center justify-between gap-3 text-[14px] text-muted">
        <span>{worth ?? <Skeleton className="h-3.5 w-16" />}</span>
        {corner && <span>{corner}</span>}
      </div>
    </div>
  );
}

/** One of two ways to trade, side by side. */
export function Way({ name, checked, onPick, title, body }: { name: string; checked: boolean; onPick: () => void; title: string; body: ReactNode }) {
  return (
    <label className="tabular relative isolate flex min-h-[64px] cursor-pointer flex-col justify-center gap-0.5 rounded-[20px] border border-line px-4 py-2.5 transition-colors hover:bg-card has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-link">
      <input type="radio" name={name} checked={checked} onChange={onPick} className="sr-only" />
      {checked && <Pill id={name} radius={20} className="-inset-px border border-link bg-link/14" />}
      <span className="text-[15px] font-medium leading-tight">{title}</span>
      <span className="text-[13px] leading-tight text-muted">{body}</span>
    </label>
  );
}

/** Says how long an order lasts, and is the way to change it. */
export const OpenFor = ({ t }: { t: Trading }) => (
  <button type="button" onClick={() => t.setSettings(true)} className="relative text-text underline underline-offset-3 after:absolute after:-inset-x-1 after:-inset-y-3.5 hover:text-link">
    stays open for {orderDays(t.days)}
  </button>
);
