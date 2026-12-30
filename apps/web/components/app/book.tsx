"use client";

import { useState } from "react";
import { Action, Notice } from "@/components/app/ui";
import { atNav, type Bid, bidBps, daysText, type Fill, money, type Order, pctText, ranked } from "@/lib/app/model";
import { covered, useDemo } from "@/lib/app/store";
import { useIssuerClock } from "@/lib/issuer-clock";

// Meeting at NAV is always teal. The darker a purple, the cheaper that bid.
const NAV_TONE = "bg-[#14b8d4]";
const BID_TONES = ["bg-brand", "bg-[#6a5cff]", "bg-[#a99fff]", "bg-[#cfc9ff]"];
const toned = (bps: number[]) => {
  let next = 0;
  return bps.map((b) => (b === 0 ? NAV_TONE : BID_TONES[Math.min(next++, BID_TONES.length - 1)]));
};

/** The visitor's purchase orders, seen as bids next to everybody else's. */
const mine = (orders: Order[], usdc: number): Bid[] =>
  orders.filter((o) => o.side === "buy").map((o) => ({ id: `mine-${o.id}`, who: "You", usdc: Math.min(o.amount, usdc), base: o.base, rate: o.rate }));

/** Everyone buying right now, cheapest for the seller first. */
export function Book({ wait }: { wait: number }) {
  const demo = useDemo();
  const all = ranked([...demo.bids, ...(demo.connected ? mine(demo.orders, demo.usdc) : [])], wait);
  const most = Math.max(...all.map((b) => b.usdc), 1);
  const tones = toned(all.map((b) => bidBps(b, wait)));

  if (!all.length) return <p className="text-[14px] text-muted">Nobody is buying right now. Reset the demo from the account button to refill it.</p>;
  return (
    <ul className="flex flex-col gap-4">
      {all.map((b, i) => (
        <li key={b.id} className="flex flex-col gap-2">
          <span className="tabular flex justify-between gap-3 text-[14px]">
            <span className={b.who === "You" ? "font-medium text-brand" : "font-medium"}>{b.who}</span>
            <span>{money(b.usdc, 0)} USDC</span>
          </span>
          <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-paper">
            <span className={`block h-full rounded-full transition-[width] duration-700 ease-ebb ${tones[i]}`} style={{ width: `${Math.max(2, (b.usdc / most) * 100)}%` }} />
          </span>
          <span className="tabular text-[13px] text-muted">
            {atNav(b) ? "Pays full price, wants to own the fund" : `Wants ${pctText(bidBps(b, wait))} off right now`}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Who buys the shares of one sale, and what each of them takes off. */
export function Fills({ fills, fee, filled }: { fills: Fill[]; fee: number; filled: number }) {
  const tones = toned(fills.map((f) => f.bps));
  return (
    <div className="flex flex-col gap-3">
      <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {fills.map((f, i) => (
          <span key={f.who} className={`${tones[i]} transition-[flex-grow] duration-700 ease-ebb`} style={{ flexGrow: Math.max(f.usdc / filled, 0.02), flexBasis: 0 }} />
        ))}
      </div>
      <ul>
        {fills.map((f, i) => (
          <li key={f.who} className="tabular flex items-start gap-2.5 py-2 text-[14px]">
            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${tones[i]}`} />
            <span className="min-w-0 flex-1">
              {f.who}
              <span className="block text-[13px] text-muted">{money(f.usdc)} LXF, {f.bps ? `${pctText(f.bps)} off` : "at full price"}</span>
            </span>
            <span>{f.bps ? `-${money((f.usdc * f.bps) / 10_000)}` : "0.00"}</span>
          </li>
        ))}
        {fee > 0 && (
          <li className="tabular flex items-center gap-2.5 py-2 text-[14px]">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-[#8a88a8]" />
            <span className="flex-1">Ebb fee, 0.01%</span>
            <span>-{money(fee)}</span>
          </li>
        )}
      </ul>
    </div>
  );
}

/** A discount running down to what it will be at the issuer's next opening. */
export function Ebbing({ now, atOpening }: { now: number; atOpening: number }) {
  const clock = useIssuerClock();
  if (!clock) return null;
  const flat = now - atOpening < 0.005;
  return (
    <div className="tabular rounded-[16px] bg-paper p-4">
      {clock.open || flat ? (
        <p className="text-[14px] text-muted">
          The discount is <span className="font-medium text-text">{pctText(now)}</span> now
          {flat && !clock.open ? ", and it stays there." : `. That is as low as it gets, because the fund is open. It rises after ${clock.at}.`}
        </p>
      ) : (
        <>
          <p className="pb-2 text-[14px] text-muted">The discount shrinks while you wait</p>
          <div className="flex items-baseline justify-between text-[18px] font-medium tracking-[-0.02em]">
            <span>{pctText(now)}</span>
            <span className="text-[#0b5c6b]">{pctText(atOpening)}</span>
          </div>
          <svg aria-hidden viewBox="0 0 300 40" preserveAspectRatio="none" className="my-1.5 h-10 w-full overflow-visible">
            <path d={`M0 4L300 ${4 + 32 * (1 - atOpening / now)}V40H0Z`} className="fill-brand/8" />
            <path d={`M0 4L300 ${4 + 32 * (1 - atOpening / now)}`} fill="none" strokeWidth="2.25" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="stroke-brand" />
          </svg>
          <div className="flex justify-between text-[13px] text-muted">
            <span>Now</span>
            <span>{clock.at}, fund opens</span>
          </div>
        </>
      )}
    </div>
  );
}

/** Orders still waiting for the other side. Renders nothing when there are none. */
export function Orders({ side, wait }: { side?: Order["side"]; wait: number }) {
  const demo = useDemo();
  const [note, setNote] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const list = demo.connected ? demo.orders.filter((o) => !side || o.side === side) : [];
  if (!list.length && !note) return null;

  const meet = (o: Order) => {
    const trade = demo.meet(o.id);
    setNote(
      trade
        ? { tone: "good", text: trade.side === "sell" ? `Done. You sold ${money(trade.shares)} LXF for ${money(trade.usdc)} USDC.` : `Done. You bought ${money(trade.shares)} LXF for ${money(trade.usdc)} USDC.` }
        : { tone: "bad", text: `Nothing moved. Your wallet no longer holds the ${o.side === "sell" ? "LXF" : "USDC"} for this order.` },
    );
  };

  return (
    <section aria-label="Orders waiting" className="rounded-card border border-line bg-white p-4 sm:p-6">
      <h2 className="text-[17px] font-medium">Your place in line</h2>
      <p className="pt-1 text-[14px] text-muted">{side === "sell" ? "Your shares stay in your wallet until someone buys them." : side === "buy" ? "Your USDC stays in your wallet until someone sells to you." : "Everything stays in your wallet until someone trades with you."}</p>
      <ul className="divide-y divide-line">
        {list.map((o) => {
          const ready = covered(o, demo);
          return (
            <li key={o.id} className="flex flex-col gap-3 py-4">
              <span className="tabular flex items-start justify-between gap-3 text-[15px]">
                <span>
                  <span className="font-medium">{o.side === "sell" ? `Sell ${money(o.amount)} LXF` : `Buy with ${money(o.amount)} USDC`}</span>
                  <span className="block text-[14px] text-muted">
                    {o.ticket ? "Return ticket, at full price" : atNav(o) ? "At full price" : `${pctText(bidBps(o, wait))} off right now`}
                  </span>
                  {ready < o.amount && <span className="block text-[14px] text-[#8a4b08]">Your wallet covers {money(ready)} of it.</span>}
                </span>
                <span className="shrink-0 text-[13px] text-muted">Ends in {daysText((o.expiresAt - Date.now()) / 86_400_000)}</span>
              </span>
              <span className="flex flex-wrap gap-2">
                <Action tone="paper" onClick={() => meet(o)} className="!min-h-11 !rounded-[13px] !px-4 !text-[14px]">Simulate a {o.side === "sell" ? "buyer" : "seller"}</Action>
                <button type="button" onClick={() => { demo.cancel(o.id); setNote(null); }} className="min-h-11 rounded-[13px] px-4 text-[14px] font-medium text-muted hover:bg-paper hover:text-text">
                  Cancel
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      {note && <div className={list.length ? "" : "pt-4"}><Notice tone={note.tone}>{note.text}</Notice></div>}
    </section>
  );
}
