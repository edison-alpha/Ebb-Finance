"use client";

import { useState } from "react";
import { Action, Skeleton } from "@/components/app/ui";
import { atNav, type Bid, bidBps, countdown, daysText, type Fill, moment, money, type Order, pctText, ranked } from "@/lib/app/model";
import { useAct, useEbb, waitingFor } from "@/lib/app/store";
import { toast } from "@/lib/app/toast";
import { useNow } from "@/lib/app/use-now";
import { useIssuerClock } from "@/lib/issuer-clock";

// Meeting at NAV is always green. The darker a blue, the cheaper that bid.
const NAV_TONE = "bg-[#3ecf8e]";
const BID_TONES = ["bg-brand", "bg-[#7d70ff]", "bg-[#a99fff]", "bg-[#d9d5ff]"];
const toned = (bps: number[]) => {
  let next = 0;
  return bps.map((b) => (b === 0 ? NAV_TONE : BID_TONES[Math.min(next++, BID_TONES.length - 1)]));
};

/** The visitor's purchase orders, seen as bids next to everybody else's. */
const mine = (orders: Order[], fund: string): Bid[] =>
  orders.filter((o) => o.side === "buy" && o.fund === fund).map((o) => ({ id: o.id, who: "You", usdc: o.covered, base: o.base, rate: o.rate }));

/** Everyone buying the picked fund right now, cheapest for the seller first. */
export function Book({ wait }: { wait: number }) {
  const ebb = useEbb();
  // What is left of a nearly filled order is not worth a line.
  const all = ranked([...ebb.bids.filter((b) => b.usdc >= 1), ...mine(ebb.orders, ebb.fund.code)], wait);
  const most = Math.max(...all.map((b) => b.usdc), 1);
  const tones = toned(all.map((b) => bidBps(b, wait)));

  if (!ebb.loaded) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-[14px] text-muted">Reading the line from the network…</p>
        {[0, 1, 2].map((i) => <span key={i} aria-hidden className="h-[52px] animate-pulse rounded-[12px] bg-paper" />)}
      </div>
    );
  }
  if (!all.length) return <p className="text-[14px] text-muted">Nobody is buying right now. Buyers usually come back within a few minutes.</p>;
  return (
    <ul className="flex flex-col gap-4">
      {all.map((b, i) => (
        <li key={b.id} className="flex flex-col gap-2">
          <span className="tabular flex justify-between gap-3 text-[14px]">
            <span className={b.who === "You" ? "font-medium text-link" : "font-medium"}>{b.who}</span>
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
          <span key={`${f.who}-${i}`} className={`${tones[i]} transition-[flex-grow] duration-700 ease-ebb`} style={{ flexGrow: Math.max(f.usdc / filled, 0.02), flexBasis: 0 }} />
        ))}
      </div>
      <ul>
        {fills.map((f, i) => (
          <li key={`${f.who}-${i}`} className="tabular flex items-start gap-2.5 py-2 text-[14px]">
            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${tones[i]}`} />
            <span className="min-w-0 flex-1">
              {f.who}
              <span className="block text-[13px] text-muted">{money(f.usdc)} USDC worth, {f.bps ? `${pctText(f.bps)} off` : "at full price"}</span>
            </span>
            <span>{f.bps ? `-${money((f.usdc * f.bps) / 10_000)}` : "0.00"}</span>
          </li>
        ))}
        {fee > 0 && (
          <li className="tabular flex items-center gap-2.5 py-2 text-[14px]">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-[#8a8a8a]" />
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
            <span className="text-aqua">{pctText(atOpening)}</span>
          </div>
          <svg aria-hidden viewBox="0 0 300 40" preserveAspectRatio="none" className="my-1.5 h-10 w-full overflow-visible">
            <path d={`M0 4L300 ${4 + 32 * (1 - atOpening / now)}V40H0Z`} className="fill-link/14" />
            <path d={`M0 4L300 ${4 + 32 * (1 - atOpening / now)}`} fill="none" strokeWidth="2.25" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="stroke-link" />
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

export const orderDays = (d: number) => (d === 1 ? "1 day" : `${d} days`);

/** Orders still waiting for the other side. Renders nothing when there are none. */
export function Orders({ wait }: { wait: number }) {
  const ebb = useEbb();
  const act = useAct({ toasts: true });
  const [doing, setDoing] = useState("");
  const list = ebb.orders;
  // Every second, but only while something here counts down.
  const now = useNow(list.some((o) => o.toFund) ? 1_000 : 30_000) ?? Date.now();
  if (!list.length) return null;

  type Doing = "meet" | "cancel" | "cash";
  const keyOf = (o: Order, what: Doing) => `${what}-${o.fund}-${o.side}-${o.id}`;
  const meet = (o: Order) => {
    setDoing(keyOf(o, "meet"));
    void act.run(async () => {
      const trade = await ebb.meet(o);
      toast("good", trade ? `Done. You ${trade.side === "sell" ? "sold" : "bought"} ${money(trade.shares)} ${trade.fund} for ${money(trade.usdc)} USDC.` : "Done. It shows up in your activity in a moment.");
    });
  };
  const cancel = (o: Order) => {
    setDoing(keyOf(o, "cancel"));
    void act.run(async () => {
      await ebb.cancel(o);
      toast("good", "Order cancelled. Nothing left your wallet.");
    });
  };

  const cash = (o: Order) => {
    setDoing(keyOf(o, "cash"));
    void act.run(async () => {
      await ebb.cashIn(o);
      toast("good", `Done. The fund paid for ${money(o.amount)} ${o.fund}.`);
    });
  };

  return (
    <section aria-label="Orders waiting" className="rounded-card border border-line bg-card p-4 sm:p-6">
      <h2 className="text-[17px] font-medium">Your open orders</h2>
      <p className="pt-1 text-[14px] text-muted">Everything stays in your wallet until someone trades with you.</p>
      <p className="pt-1 text-[14px] text-muted">Nobody there yet? This is a test network, so one of our own test accounts can fill your order.</p>
      <ul className="divide-y divide-line">
        {list.map((o) => {
          const doingThis = (what: Doing) => act.busy && doing === keyOf(o, what);
          const left = o.expiresAt - now;
          const ended = o.toFund && left <= 0;
          return (
            <li key={`${o.fund}-${o.side}-${o.id}`} className="flex flex-col gap-3 py-4">
              <span className="tabular flex items-start justify-between gap-3 text-[15px]">
                <span>
                  <span className="font-medium">{o.side === "sell" ? `Sell ${money(o.amount)} ${o.fund}` : `Buy ${o.fund} with ${money(o.amount)} USDC`}</span>
                  <span className="block text-[14px] text-muted">
                    {ended ? "No buyer took these, so the fund pays for them now. This takes about a minute." : o.toFund ? "At full price, from a buyer or from the fund" : atNav(o) ? "At full price" : `${pctText(bidBps(o, wait))} off${o.rate ? " right now" : ""}`}
                  </span>
                  {!ended && o.covered < o.amount - 0.005 && <span className="block text-[14px] text-warn">Your wallet covers {money(o.covered)} of it.</span>}
                </span>
                <span className="shrink-0 text-[13px] text-muted">{ended ? "Being paid" : o.toFund ? `Fund pays ${left < 3_600_000 ? `in ${countdown(left)}` : moment(o.expiresAt)}` : `Ends in ${daysText(left / 86_400_000)}`}</span>
              </span>
              <span className="flex flex-wrap gap-2">
                {ended ? (
                  <Action tone="paper" disabled={act.busy} onClick={() => cash(o)} className="!min-h-11 !rounded-[13px] !px-4 !text-[14px]">{doingThis("cash") ? waitingFor(ebb.wallet) : "Collect it myself"}</Action>
                ) : (
                  <Action tone="paper" disabled={act.busy} onClick={() => meet(o)} className="!min-h-11 !rounded-[13px] !px-4 !text-[14px]">{doingThis("meet") ? "A test account is trading…" : "Fill with a test account"}</Action>
                )}
                <button type="button" disabled={act.busy} onClick={() => cancel(o)} className="min-h-11 rounded-[13px] px-4 text-[14px] font-medium text-muted enabled:hover:bg-paper enabled:hover:text-text">
                  {doingThis("cancel") ? waitingFor(ebb.wallet) : "Cancel"}
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
