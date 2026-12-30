"use client";

import { ArrowUpDownIcon } from "@moebicon/pro/icons/arrow-up-down";
import { CheckIcon } from "@moebicon/pro/icons/check";
import { HandshakeIcon } from "@moebicon/pro/icons/handshake";
import { ShieldCheckIcon } from "@moebicon/pro/icons/shield-check";
import { type ReactNode, useRef, useState } from "react";
import { ChainIcon, MainToken } from "@/components/icons/brand";
import { RollingNumber } from "@/components/motion/rolling-number";
import { Dot } from "@/components/ui/primitives";
import { gsap, MOTION_OK, useGSAP } from "@/lib/gsap";
import { useIssuerClock } from "@/lib/issuer-clock";
import { bidBps, clockWait, pctText, quoteAt, sharesFor } from "@/lib/app/model";
import { demoBids, usd } from "@/lib/site";

const BALANCE = 25_000;
const action = ["Find buyers", "Review sale", "Confirm sale", "Start over"];

type Side = "sell" | "receive";

function Panel({ on, className = "", children }: { on: boolean; className?: string; children: ReactNode }) {
  return (
    <div data-on={on} className={`focus-panel ${className}`}>
      {children}
    </div>
  );
}

function Note({ at, className, children }: { at: number; className: string; children: ReactNode }) {
  return (
    <div
      data-note={at}
      className={`absolute z-10 hidden items-center gap-3 whitespace-nowrap rounded-[18px] bg-white p-3 pr-4.5 text-text shadow-[0_24px_60px_-20px_#07061a99] notes:flex ${className}`}
    >
      {children}
    </div>
  );
}

/** A simulated exit, driven by the walkthrough's step. Nothing is sent anywhere. */
export function ExitWidget({ step, goTo }: { step: number; goTo: (step: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const flips = useRef(0);
  const clock = useIssuerClock();
  // The visitor types one side and Ebb works out the other. The swap button changes which.
  const [typed, setTyped] = useState<Side>("sell");
  const [amount, setAmount] = useState(10_000);
  const [ticket, setTicket] = useState(false);
  // Priced to the hour, so the figures hold still while someone reads them.
  const wait = Math.round(clockWait(clock) * 24) / 24;
  const sides: Record<Side, { label: string; token: ReactNode; max: number }> = {
    sell: { label: "You sell", token: <><MainToken size={22} /> BENJI</>, max: BALANCE },
    receive: { label: "You receive", token: <><ChainIcon name="usdc" size={22} /> USDC</>, max: Math.floor(quoteAt(BALANCE, demoBids, wait).out) },
  };
  const other: Side = typed === "sell" ? "receive" : "sell";
  const quoted = step >= 1 && amount > 0;
  const quote = quoteAt(typed === "sell" ? amount : sharesFor(amount, demoBids, wait), demoBids, wait);
  const receive = quote.out;
  const result = typed === "sell" ? receive : quote.shares;

  const { contextSafe } = useGSAP({ scope: ref });
  const swap = contextSafe(() => {
    setTyped(other);
    setAmount(Math.min(sides[other].max, Math.round(result)));
    if (!matchMedia(MOTION_OK).matches) return;
    // The slots already hold each other's content, so play them in from the opposite place.
    const slots = gsap.utils.toArray<HTMLElement>("[data-slot]", ref.current);
    const travel = slots[1].offsetTop - slots[0].offsetTop;
    const from = { opacity: 0.2, filter: "blur(8px)" };
    const to = { y: 0, opacity: 1, filter: "blur(0px)", duration: 0.65, ease: "back.out(1.3)", clearProps: "transform,opacity,filter" };
    gsap.fromTo(slots[0], { ...from, y: travel }, to);
    gsap.fromTo(slots[1], { ...from, y: -travel }, to);
    gsap.to("[data-swap]", { rotation: ++flips.current * 180, duration: 0.7, ease: "back.out(1.8)" });
  });

  useGSAP(
    () => {
      const motion = matchMedia(MOTION_OK).matches;
      gsap.to("[data-bid]", {
        opacity: quoted ? 1 : 0,
        y: quoted ? 0 : 14,
        filter: quoted ? "blur(0px)" : "blur(8px)",
        duration: motion ? 0.6 : 0,
        stagger: motion && quoted ? 0.12 : 0,
        overwrite: true,
      });
      gsap.utils.toArray<HTMLElement>("[data-note]", ref.current).forEach((note, i) => {
        const show = step >= Number(note.dataset.note);
        gsap.to(note, {
          autoAlpha: show ? 1 : 0,
          y: show ? 0 : 30,
          scale: show ? 1 : 0.9,
          filter: show ? "blur(0px)" : "blur(12px)",
          duration: motion ? 0.8 : 0,
          delay: motion && show ? i * 0.14 : 0,
          ease: show ? "back.out(1.6)" : "power2.in",
          overwrite: true,
        });
      });
      // Settling sends rings out from the widget, like a drop into the bowl.
      if (motion && step === 3)
        gsap.fromTo(
          "[data-ring]",
          { scale: 0.55, opacity: 0.9 },
          { scale: 1.7, opacity: 0, duration: 2.2, stagger: 0.25, ease: "power2.out", overwrite: true },
        );
    },
    { scope: ref, dependencies: [step, quoted] },
  );

  // Which step puts each token in focus.
  const inFocus = (side: Side) => (side === "sell" ? step === 0 : step === 1 || step === 3);

  return (
    <div
      ref={ref}
      data-stage
      className="grain relative isolate flex items-center justify-center overflow-hidden rounded-[28px] bg-ultra px-4 py-10 sm:rounded-stage pin:h-[min(660px,calc(100*var(--svh)-112px))] pin:py-0"
    >
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_55%,#5b66ff_0%,#1501a600_66%)] opacity-90" />
      {[0, 1, 2].map((ring) => (
        <div key={ring} aria-hidden data-ring className="absolute size-[480px] rounded-full border border-aqua/70 opacity-0" />
      ))}

      <div className="relative w-full max-w-[400px]">
        <div className="flex flex-col gap-2.5 rounded-[24px] bg-white p-4 text-text shadow-[0_40px_90px_-30px_#07061acc]">
          <div className="flex items-center justify-between gap-3 pl-1">
            <p className="text-[17px] font-medium tracking-[-0.02em]">Sell shares</p>
            <p className="tabular flex min-h-7 items-center gap-2 rounded-full bg-paper px-3 font-mono text-[11px] text-text/80">
              {clock && (
                <>
                  <Dot className={clock.open ? "bg-mint" : "bg-[#d97a12]"} />
                  Fund {clock.open ? "closes" : "opens"} {clock.at}
                </>
              )}
            </p>
          </div>

          <div className="relative flex flex-col gap-1">
            <div data-slot>
              <Panel on={inFocus(typed)} className="rounded-[16px] bg-paper px-4 py-3 focus-within:ring-2 focus-within:ring-brand">
                <div className="flex justify-between text-[13px] text-muted">
                  <label htmlFor="amount">{sides[typed].label}</label>
                  <button
                    type="button"
                    className="tabular -my-3 rounded py-3 underline-offset-4 hover:underline"
                    onClick={() => setAmount(sides[typed].max)}
                  >
                    {typed === "sell" ? "Balance" : "Up to"} {sides[typed].max.toLocaleString("en-US")}
                  </button>
                </div>
                <div className="mt-1 flex items-center gap-3">
                  <input
                    id="amount"
                    inputMode="numeric"
                    autoComplete="off"
                    value={amount ? amount.toLocaleString("en-US") : ""}
                    placeholder="0"
                    onChange={(e) => setAmount(Math.min(sides[typed].max, Number(e.target.value.replace(/\D/g, ""))))}
                    className="tabular w-full min-w-0 bg-transparent text-[28px] font-light leading-tight tracking-[-0.03em] outline-none placeholder:text-muted"
                  />
                  <span className="flex items-center gap-2 text-[15px] font-medium">{sides[typed].token}</span>
                </div>
              </Panel>
            </div>

            <button
              type="button"
              onClick={swap}
              aria-label={typed === "sell" ? "Enter the USDC you want to receive instead" : "Enter the BENJI you want to sell instead"}
              className="absolute left-1/2 top-1/2 z-10 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[13px] border-4 border-white bg-brand text-white transition-colors hover:bg-[#2a10d0] focus-visible:outline-brand"
            >
              <span data-swap className="grid">
                <ArrowUpDownIcon size={17} strokeWidth={2.2} />
              </span>
            </button>

            <div data-slot>
              <Panel on={inFocus(other)} className="rounded-[16px] border border-line px-4 py-3">
                <div className="flex justify-between text-[13px] text-muted">
                  <span>{sides[other].label}</span>
                  <span className="tabular">{quoted ? `Costs ${pctText(quote.bps)}` : "No buyers yet"}</span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-3">
                  <span className="tabular text-[28px] font-light leading-tight tracking-[-0.03em]">
                    <RollingNumber value={quoted ? result : 0} format={usd} />
                  </span>
                  <span className="flex items-center gap-2 text-[15px] font-medium">{sides[other].token}</span>
                </div>
              </Panel>
            </div>
          </div>

          <Panel on={step === 1}>
            <ul aria-label="Who is buying, and the discount they ask" className="tabular grid grid-cols-3 gap-1.5">
              {demoBids.map((bid) => {
                const bps = bidBps(bid, wait);
                const used = quoted && quote.fills.some((fill) => fill.who === bid.who);
                return (
                  <li key={bid.id} className={`rounded-[12px] border px-2.5 py-2 ${used ? "border-mint/50 bg-mint-soft" : "border-line"}`}>
                    <span data-bid className="block text-[12px] leading-tight text-muted">
                      {bid.who.replace("Trading firm", "Firm").replace("Waiting investors", "Investors")}
                      <span className="block pt-0.5 text-[14px] font-medium text-text">{bps ? `${pctText(bps)} off` : "Full price"}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel on={step === 3}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[12px] bg-paper px-3 text-[13px] has-focus-visible:outline-2 has-focus-visible:outline-brand">
              <input type="checkbox" checked={ticket} onChange={(e) => setTicket(e.target.checked)} className="size-[18px] shrink-0 accent-brand outline-none" />
              Return ticket: get in line to buy back at full price
            </label>
          </Panel>

          <button
            type="button"
            disabled={!amount}
            onClick={() => goTo((step + 1) % 4)}
            className="btn btn-brand min-h-[48px] w-full rounded-control bg-brand font-medium text-white hover:bg-[#2a10d0] focus-visible:outline-brand disabled:cursor-not-allowed disabled:bg-muted"
          >
            {amount ? action[step] : "Enter an amount"}
          </button>
          <p role="status" className="text-center text-[12px] leading-[18px] text-muted">
            {step < 2 && "Simulated price. No wallet needed."}
            {step === 2 && "Shares and USDC change hands together, or not at all."}
            {step === 3 && (ticket ? "Simulated. Your USDC now waits for a full-price seller." : `Simulated. ${usd(receive)} USDC received.`)}
          </p>
        </div>

        <Note at={2} className="-left-20 bottom-[calc(100%-8px)]">
          <ShieldCheckIcon variant="glass" hue={245} size={32} />
          <span className="text-[14px] font-medium leading-tight">
            Both sides approved
            <span className="block text-[12px] font-normal text-muted">by the fund</span>
          </span>
        </Note>
        <Note at={2} className="-right-20 top-[calc(100%-8px)]">
          <HandshakeIcon variant="glass" hue={245} size={32} />
          <span className="text-[14px] font-medium leading-tight">
            Swapped in one step
            <span className="block text-[12px] font-normal text-muted">both sides or neither</span>
          </span>
        </Note>
        <Note at={3} className="-left-20 top-[calc(100%-8px)]">
          <span className="grid size-8 place-items-center rounded-full bg-mint-soft text-mint">
            <CheckIcon size={18} strokeWidth={2.4} />
          </span>
          <span className="tabular text-[14px] font-medium leading-tight">
            +{usd(receive)} USDC
            <span className="block text-[12px] font-normal text-muted">Simulated sale</span>
          </span>
        </Note>
      </div>
    </div>
  );
}
