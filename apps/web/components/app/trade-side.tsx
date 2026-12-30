"use client";

import { ORDER_DAYS, type OrderDays } from "@ebb/sdk";
import { SettingsIcon } from "@moebicon/pro/icons/settings";
import { SwapVerticalIcon } from "@moebicon/pro/icons/swap-vertical";
import { type ReactNode, useEffect, useRef } from "react";
import { orderDays } from "@/components/app/book";
import { Action, amountSize, Dialog, Segmented } from "@/components/app/ui";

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
            className={`min-h-11 rounded-[14px] px-5 text-[16px] font-medium transition-colors ${on ? "bg-brand text-white" : "text-muted hover:bg-white hover:text-text"}`}
          >
            {side === "sell" ? "Sell" : "Buy"}
          </button>
        );
      })}
    </div>
  );
}

function Settings({ t }: { t: Trading }) {
  return (
    <>
      <button type="button" aria-label="Trade settings" title="Trade settings" aria-haspopup="dialog" onClick={() => t.setSettings(true)} className="grid size-11 place-items-center rounded-[14px] text-muted transition-colors hover:bg-white hover:text-text">
        <SettingsIcon size={22} />
      </button>
      <Dialog open={t.settings} onClose={() => t.setSettings(false)} title="Trade settings">
        <div className="flex flex-col gap-2">
          <h3 className="text-[15px] font-medium">Order stays open for</h3>
          <p className="text-[14px] text-muted">For orders that wait. After that they end by themselves, and you can cancel at any time.</p>
          <Segmented label="Order stays open for" value={String(t.days)} onChange={(v) => t.setDays(Number(v) as OrderDays)} options={ORDER_DAYS.map((d) => ({ value: String(d), label: orderDays(d) }))} />
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-[15px] font-medium">Price protection</h3>
          <p className="text-[14px] text-muted">For selling now. The sale is cancelled if the payout falls by more than this before it settles.</p>
          <Segmented label="Price protection" value={t.slip} onChange={t.setSlip} options={[{ value: "0.05", label: "0.05%" }, { value: "0.1", label: "0.1%" }, { value: "0.5", label: "0.5%" }]} />
        </div>
        <Action onClick={() => t.setSettings(false)}>Done</Action>
      </Dialog>
    </>
  );
}

/** One card in the middle of the page, with the two sides and the settings above it. */
export function TradeCard({ t, children, below }: { t: Trading; children: ReactNode; below?: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-5">
      <h1 className="sr-only">{t.side === "sell" ? "Sell fund shares" : "Buy fund shares"}</h1>
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <SideTabs t={t} />
          <Settings t={t} />
        </div>
        <section aria-label="Trade" className="flex flex-col gap-3 rounded-card border border-line bg-white p-3 sm:p-4">{children}</section>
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
      className="relative z-10 -my-6 grid size-12 place-items-center self-center rounded-[16px] border-4 border-white bg-brand text-white transition-colors hover:bg-ultra"
    >
      <SwapVerticalIcon size={20} strokeWidth={2.2} />
    </button>
  );
}

/** What comes out of the trade. Outlined, so it does not look like a box to type in. */
export function OutBox({ label, corner, amount, dim, token, children }: { label: string; corner?: ReactNode; amount: string; dim: boolean; token: ReactNode; children?: ReactNode }) {
  return (
    <div data-out className="rounded-[20px] border border-line p-4 sm:px-5">
      <div className="tabular flex min-h-6 items-center justify-between gap-3 text-[14px] text-muted">
        <span>{label}</span>
        {corner && <span>{corner}</span>}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
        <span aria-live="polite" className={`tabular min-w-0 truncate ${amountSize(amount)} tracking-[-0.035em] ${dim ? "text-muted/50" : ""}`}>{amount}</span>
        {token}
      </div>
      {children}
    </div>
  );
}

/** One of two ways to trade, side by side. */
export function Way({ name, checked, onPick, title, body }: { name: string; checked: boolean; onPick: () => void; title: string; body: ReactNode }) {
  return (
    <label className="tabular flex min-h-[62px] cursor-pointer flex-col justify-center gap-0.5 rounded-[16px] border border-line px-4 py-2.5 transition-colors hover:bg-paper has-checked:border-brand has-checked:bg-brand/8 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
      <input type="radio" name={name} checked={checked} onChange={onPick} className="sr-only" />
      <span className="text-[15px] font-medium leading-tight">{title}</span>
      <span className="text-[13px] leading-tight text-muted">{body}</span>
    </label>
  );
}

/** Says how long an order lasts, and is the way to change it. */
export const OpenFor = ({ t }: { t: Trading }) => (
  <button type="button" onClick={() => t.setSettings(true)} className="relative text-text underline underline-offset-3 after:absolute after:-inset-x-1 after:-inset-y-3.5 hover:text-brand">
    stays open for {orderDays(t.days)}
  </button>
);
