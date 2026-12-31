"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { ChainIcon, MainToken } from "@/components/icons/brand";
import { RollingNumber } from "@/components/motion/rolling-number";
import { useLive } from "@/components/sections/protocol-art";
import { bidBps } from "@/lib/app/model";
import { EXAMPLE_OUT, usd } from "@/lib/site";

/** Two people on either side of a closed fund. Their assets sit in their own
 *  wallets, then both change places at once. It plays by itself the first time
 *  it is seen; after that the button decides. */
export function Crossing() {
  const ref = useRef<HTMLDivElement>(null);
  const live = useLive(ref);
  const played = useRef(false);
  const [met, setMet] = useState(false);

  useEffect(() => {
    if (!live || played.current) return;
    const id = setTimeout(() => {
      played.current = true;
      setMet(true);
    }, 1600);
    return () => clearTimeout(id);
  }, [live]);

  const swap = () => {
    played.current = true;
    setMet((now) => !now);
  };
  const wallet = (title: string, holds: string) => (
    <div className="flex min-w-0 flex-col items-center rounded-[18px] bg-paper px-2 py-5 text-center">
      <p className="text-[15px] font-medium">{title}</p>
      <span aria-hidden className="h-[72px]" />
      <p aria-live="polite" className="tabular text-[14px] text-muted">{holds}</p>
    </div>
  );
  // Both coins ride the same track; meeting swaps their ends.
  const coin = (left: string, child: ReactNode) => (
    <span
      aria-hidden
      className="absolute top-[54px] grid size-12 -translate-x-1/2 place-items-center rounded-full bg-white shadow-[0_6px_16px_-6px_#1900a766] transition-[left] duration-1000 ease-ebb"
      style={{ left }}
    >
      {child}
    </span>
  );

  return (
    <div ref={ref} className="flex flex-col gap-5">
      <div className="relative grid grid-cols-2 gap-2 sm:gap-24 lg:gap-20">
        {wallet("Leaving the fund", met ? `${usd(EXAMPLE_OUT)} USDC` : "10,000 BENJI")}
        {wallet("Joining the fund", met ? "10,000 BENJI" : "10,000 USDC")}
        <span aria-hidden className="absolute left-1/4 right-1/4 top-[78px] border-t-2 border-dashed border-brand/25" />
        <span className="absolute left-1/2 top-[78px] hidden -translate-x-1/2 -translate-y-1/2 rounded-[10px] bg-brand px-2.5 py-1.5 text-[12px] font-medium text-white sm:block">Full price</span>
        {coin(met ? "79%" : "21%", <MainToken size={36} />)}
        {coin(met ? "21%" : "79%", <ChainIcon name="usdc" size={36} />)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[42ch] text-[13px] leading-normal text-muted">
          {met ? "Both got what they wanted, in one step. Ebb keeps only its 0.01% fee." : "Both are waiting for Monday. Each still holds their own side."}
        </p>
        <button
          type="button"
          onClick={swap}
          className="btn btn-brand min-h-11 rounded-[14px] bg-brand px-5 text-[14px] font-medium text-white hover:bg-[#2a10d0]"
        >
          {met ? "Start over" : "Let them swap"}
        </button>
      </div>
    </div>
  );
}

const bidders = [
  { who: "Firm A", base: 1, rate: 300 },
  { who: "Firm B", base: 3, rate: 500 },
  { who: "Firm C", base: 0, rate: 600 },
];
// Hours left until the fund pays, at a few moments of one weekend.
const moments = [
  { at: "Fri 17:01", hours: 88 },
  { at: "Sat 12:00", hours: 69 },
  { at: "Sun 12:00", hours: 45 },
  { at: "Mon 08:00", hours: 25 },
];
const SHARES = 10_000;

/** Standing bids through a weekend. Nobody edits them: the wait alone makes them
 *  cheaper, and one overtakes another on the way. */
export function TideBids() {
  const ref = useRef<HTMLDivElement>(null);
  const live = useLive(ref);
  const [frame, setFrame] = useState(0);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!live || held) return;
    const id = setInterval(() => setFrame((f) => (f + 1) % moments.length), 2600);
    return () => clearInterval(id);
  }, [live, held]);

  const quotes = bidders.map((b) => bidBps(b, moments[frame].hours / 24));
  const order = bidders.map((_, i) => i).sort((a, b) => quotes[a] - quotes[b]);
  const best = order[0];

  return (
    <div ref={ref} className="flex flex-col gap-4">
      <div role="group" aria-label="Moment of the weekend" className="grid grid-cols-4 gap-1 rounded-[14px] bg-paper p-1">
        {moments.map((m, i) => (
          <button
            key={m.at}
            type="button"
            aria-pressed={i === frame}
            onClick={() => {
              setHeld(true);
              setFrame(i);
            }}
            className={`tabular min-h-11 rounded-[11px] px-1 text-[13px] leading-tight transition-colors ${i === frame ? "bg-white font-medium shadow-[0_1px_3px_#0b0a1f1f]" : "text-muted hover:text-text"}`}
          >
            {m.at}
          </button>
        ))}
      </div>
      <ul className="relative h-[152px]">
        {bidders.map((bid, i) => (
          <li
            key={bid.who}
            className="tabular absolute inset-x-0 top-0 grid grid-cols-[60px_1fr_64px] items-center gap-3 text-[14px] transition-transform duration-700 ease-ebb"
            style={{ transform: `translateY(${order.indexOf(i) * 54}px)` }}
          >
            <span className={i === best ? "font-medium" : "text-muted"}>{bid.who}</span>
            <span className="h-11 overflow-hidden rounded-[12px] bg-paper">
              <span
                className={`block h-full rounded-[12px] transition-[width,background-color] duration-700 ease-ebb ${i === best ? "bg-brand" : "bg-brand/15"}`}
                style={{ width: `${quotes[i] * 11}%` }}
              />
            </span>
            <span className={`text-right ${i === best ? "font-medium" : "text-muted"}`}>
              <RollingNumber value={quotes[i]} format={(n) => `${(n / 100).toFixed(3)}%`} />
            </span>
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-3 text-[13px] text-muted">
        <span>Example: {bidders[best].who} pays for 10,000 shares</span>
        <span className="tabular text-[17px] font-medium text-text">
          <RollingNumber value={SHARES * (1 - quotes[best] / 10_000)} format={usd} /> USDC
        </span>
      </p>
    </div>
  );
}
