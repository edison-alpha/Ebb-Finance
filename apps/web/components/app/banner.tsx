"use client";

import { CheckIcon } from "@moebicon/pro/icons/check";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { OpenAccount } from "@/components/app/open-account";
import { SendButton } from "@/components/app/send-to-base";
import { Figures } from "@/components/app/ui";
import { daysText, money, type Quote } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { NAV } from "@/lib/site";

const go = "btn btn-white inline-flex min-h-12 items-center justify-center rounded-[14px] bg-white px-5 text-[15px] font-medium text-brand hover:bg-[#e8e6ff] disabled:opacity-60";
const quiet = "btn btn-glass inline-flex min-h-12 items-center justify-center rounded-[14px] bg-white/12 px-5 text-[15px] font-medium text-white hover:bg-white/20";

/** The first thing on Home: what Ebb does or what you hold, then the one thing to do next.
 *  The three steps tick themselves off from what the visitor really did, and leave once all are done. */
export function Banner({ amount, q }: { amount: number; q: Quote | null }) {
  const ebb = useEbb();
  const did = (side: "sell" | "buy") => ebb.orders.some((o) => o.side === side) || ebb.trades.some((t) => t.side === side);
  const steps: { title: string; body: string; done: boolean; action: ReactNode }[] = [
    {
      title: ebb.empty ? "Add testnet funds" : "Open an account",
      body: ebb.empty ? "Your wallet gets 250,000 shares of each fund and 50,000 USDC on Stellar testnet. You approve it once." : "It starts with 250,000 shares of each fund and 50,000 USDC on Stellar testnet. No wallet, no sign-up.",
      done: ebb.connected && !ebb.empty,
      action: <OpenAccount className={go} />,
    },
    {
      title: "Sell some shares",
      body: "See who buys them, what it costs, and the money arriving.",
      done: ebb.connected && did("sell"),
      action: <Link href="/exit?amount=10000" className={go}>Sell 10,000 shares</Link>,
    },
    {
      title: "Buy some shares",
      body: "Now be the other side. Your order buys from the next person who sells.",
      done: ebb.connected && did("buy"),
      action: <Link href="/earn" className={go}>Place a buy order</Link>,
    },
  ];
  const next = steps.findIndex((s) => !s.done);

  return (
    <div className="grain relative isolate overflow-hidden rounded-[28px] bg-ultra text-white">
      <div className="relative">
        {/* Beside the text the wave fades out before it reaches the words; on a phone it runs in below them. */}
        <div className="absolute inset-0 overflow-hidden md:[mask-image:linear-gradient(90deg,transparent_440px,#000_620px)]">
          <Image
            src="/art/wave.webp"
            alt=""
            width={1792}
            height={768}
            sizes="(min-width: 1280px) 1080px, (min-width: 768px) 770px, 450px"
            loading="eager"
            className="absolute -bottom-8 -right-3 h-[190px] w-auto max-w-none [mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent_8%,#000_42%),linear-gradient(transparent_4%,#000_30%,#000_74%,transparent_96%)] md:-right-1 md:h-[330px] xl:-bottom-14 xl:h-[460px]"
          />
        </div>
        <div className={`relative flex flex-col items-start gap-6 p-5 pb-[148px] transition-opacity duration-300 sm:px-8 sm:pt-8 md:pb-8 lg:p-10 ${ebb.ready ? "" : "opacity-0"}`}>
          {ebb.connected ? (
            <header>
              <h1 className="text-[16px] text-white/85">Your account</h1>
              <p className="tabular pt-1 text-[clamp(44px,5.4vw,68px)] font-light leading-none tracking-[-0.045em]">${money(ebb.allShares * NAV + ebb.usdc, 0)}</p>
              <p className="max-w-[40ch] pt-3 text-[15px] text-white/85">Your fund shares and digital dollars on Stellar testnet. One share is worth one dollar.</p>
            </header>
          ) : (
            <header>
              <h1 className="display max-w-[12ch] text-[clamp(38px,4.6vw,58px)]">Sell fund shares, any day</h1>
              <p className="max-w-[42ch] pt-3 text-[16px] leading-[1.5] text-white/85">A fund pays you back only on business days, about a day later. Here, someone else buys your shares now, even on a Sunday.</p>
            </header>
          )}

          <Figures
            items={
              ebb.connected
                ? [["Shares in all funds", money(ebb.allShares, 0)], ["Digital dollars", `${money(ebb.usdc, 0)} USDC`], ["Orders waiting", String(ebb.orders.length)]]
                : [[`Sell ${money(amount, 0)} ${ebb.fund.code} now`, !q ? "…" : q.short > 0 ? "Not enough buyers" : `${money(q.out)} USDC`], [`Or wait ${q ? daysText(q.waitDays) : "…"}`, `${money(amount * NAV, 0)} USDC`]]
            }
          />

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2.5">
              {next < 0 ? <Link href="/exit" className={go}>Sell shares</Link> : steps[next].action}
              {next < 0 ? <Link href="/earn" className={quiet}>Buy shares</Link> : <Link href="/proof" className={quiet}>See the proof</Link>}
              {ebb.connected && ebb.usdc > 0 && <SendButton className={quiet} />}
            </div>
            {next >= 0 && <p className="max-w-[44ch] text-[14px] text-white/85">{steps[next].body}</p>}
          </div>
        </div>
      </div>

      {next >= 0 && (
        <section aria-label="Try it in three steps" className={`relative border-t border-white/20 bg-ultra/60 transition-opacity duration-300 ${ebb.ready ? "" : "opacity-0"}`}>
          <ol className="grid grid-cols-3 divide-x divide-white/20">
            {steps.map((step, i) => (
              <li key={step.title} aria-current={i === next ? "step" : undefined} className="flex gap-2.5 px-3 py-4 max-sm:flex-col sm:items-center sm:gap-3 sm:px-8 lg:px-10">
                <span className={`tabular grid size-7 shrink-0 place-items-center rounded-full text-[14px] font-medium ${step.done ? "bg-aqua text-ink" : i === next ? "bg-white text-brand" : "border border-white/45 text-white/85"}`}>
                  {step.done ? <CheckIcon size={16} strokeWidth={2.8} /> : i + 1}
                </span>
                <span className={`text-[14px] leading-snug sm:text-[15px] ${i === next ? "font-medium" : "text-white/85"}`}>
                  {step.title}
                  {step.done && <span className="sr-only">, done</span>}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
