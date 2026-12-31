"use client";

import { ArrowRightIcon } from "@moebicon/pro/icons/arrow-right";
import { BankIcon } from "@moebicon/pro/icons/bank";
import { CheckIcon } from "@moebicon/pro/icons/check";
import Image from "next/image";
import Link from "next/link";
import { OpenAccount } from "@/components/app/open-account";
import { SendButton } from "@/components/app/payout";
import { Figures, Skeleton } from "@/components/app/ui";
import { ChainIcon, FundToken } from "@/components/icons/brand";
import { fundTakes, moment, money, type Quote } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { NAV } from "@/lib/site";

const button = "btn inline-flex min-h-12 items-center justify-center rounded-[14px] px-5 text-[15px] font-medium text-white";
const go = `${button} btn-brand bg-brand hover:bg-brand-hover`;
const quiet = `${button} btn-glass bg-white/12 hover:bg-white/20`;

/** The whole idea in three pictures, with today's own figures, for someone who has never held a fund. */
function Idea({ shares, q, now }: { shares: number; q: Quote | null; now: number | null }) {
  const { code } = useEbb().fund;
  const parts = [
    { icon: <FundToken code={code} size={44} />, title: "You own part of a fund", body: "The fund lends to governments and earns interest. Your part is called shares. Here one share is worth one dollar." },
    { icon: <ChainIcon name="usdc" size={44} />, title: "A buyer pays you now", body: q && !q.short ? `Sell ${money(shares, 0)} ${code} and get $${money(q.out)} within seconds, day or night. You get it in USDC, a digital dollar.` : "You get USDC, a digital dollar, within seconds, day or night." },
    { icon: <span className="grid size-11 place-items-center rounded-full bg-mint-soft text-good"><BankIcon size={22} variant="solid" /></span>, title: "No buyer? The fund pays", body: `Ask for the full price, and the fund pays for whatever nobody bought${now === null ? "" : `, by ${moment(fundTakes(now))}`}.` },
  ];
  return (
    <section aria-label="How it works">
      <ol className="grid gap-x-10 gap-y-5 pt-6 md:grid-cols-3">
        {parts.map((p, i) => (
          <li key={p.title} className="relative flex gap-3.5">
            <span aria-hidden className="shrink-0">{p.icon}</span>
            <span className="min-w-0">
              <span className="block text-[17px] font-medium leading-snug tracking-[-0.01em]">{p.title}</span>
              <span className="tabular block pt-1 text-[14px] leading-[1.5] text-muted">{p.body}</span>
            </span>
            {i < 2 && <ArrowRightIcon aria-hidden size={18} className="absolute -right-[29px] top-3.5 text-muted max-md:hidden" />}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The first thing on Home, open on the page: what Ebb does or what you hold, then the one thing to do next.
 *  A visitor sees the idea under it. With an account, three steps tick themselves off and leave once all are done. */
export function Banner({ shares, q, now }: { shares: number; q: Quote | null; now: number | null }) {
  const ebb = useEbb();
  const did = (side: "sell" | "buy") => ebb.orders.some((o) => o.side === side) || ebb.trades.some((t) => t.side === side);
  const steps = [
    {
      title: ebb.empty ? "Add testnet funds" : !ebb.connected ? "Connect a wallet" : ebb.wallet ? "Wallet connected" : "Account opened",
      body: ebb.empty ? "Your wallet gets 250,000 shares of each fund and 50,000 USDC on Stellar testnet. You approve it once." : "You start with 250,000 shares of each fund and 50,000 USDC on Stellar testnet. No wallet? Pick Instant account.",
      done: ebb.connected && !ebb.empty,
    },
    { title: "Sell some shares", body: "You see who buys them, what it costs, and the money arriving.", done: ebb.connected && did("sell") },
    { title: "Buy some shares", body: "Now be the other side. Your order buys from the next person who sells.", done: ebb.connected && did("buy") },
  ];
  const next = steps.findIndex((s) => !s.done);

  const start = !ebb.connected || ebb.empty;

  return (
    <div className="relative">
      {/* The wave stands on the line under it, and needs the black behind it to blend into. Beside the text it fades out before it reaches the words. */}
      <div className="relative isolate overflow-hidden border-b border-line bg-ink">
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-[190px] overflow-hidden mix-blend-screen sm:h-full sm:[mask-image:linear-gradient(90deg,transparent_40%,#000_62%)]">
          <Image
            src="/art/wave-black.webp"
            alt=""
            width={1792}
            height={768}
            sizes="(min-width: 1024px) 1080px, (min-width: 640px) 840px, 450px"
            loading="eager"
            className="absolute -bottom-9 -right-3 h-[190px] w-auto max-w-none [mask-composite:intersect] [mask-image:linear-gradient(90deg,transparent_8%,#000_42%),linear-gradient(transparent_2%,#000_24%)] sm:-bottom-[72px] sm:h-[360px] lg:-bottom-[92px] lg:h-[460px]"
          />
        </div>
        <div className={`flex flex-col items-start gap-6 pb-[172px] pt-2 transition-opacity duration-300 sm:min-h-[400px] sm:justify-center sm:py-8 ${ebb.ready ? "" : "opacity-0"}`}>
          {start ? (
            <header>
              <h1 className="display max-w-[12ch] text-[clamp(44px,6vw,76px)]">Cash out your fund, any day</h1>
              <p className="max-w-[40ch] pt-4 text-[17px] leading-[1.5] text-white/85">Funds only pay you back in office hours. Here a buyer pays you right away. If nobody buys, the fund still pays you when it opens.</p>
            </header>
          ) : (
            <>
              <header>
                <h1 className="text-[16px] text-muted">Your account</h1>
                <p className="tabular pt-1.5 text-[clamp(50px,7vw,88px)] font-light leading-none tracking-[-0.05em]">{ebb.counted ? money(ebb.allShares * NAV + ebb.usdc, 0) : <Skeleton className="h-[0.7em] w-[4.2em]" />}</p>
              </header>
              <Figures items={[["Shares in all funds", ebb.counted ? money(ebb.allShares, 0) : <Skeleton key="shares" />], ["Digital dollars", ebb.counted ? `${money(ebb.usdc, 0)} USDC` : <Skeleton key="usdc" />], ["Orders waiting", ebb.counted && ebb.loaded ? String(ebb.orders.length) : <Skeleton key="orders" className="h-[0.8em] w-[1.5em]" />]]} />
            </>
          )}
          <div className="flex flex-wrap gap-2.5">
            {start ? (
              <>
                <OpenAccount className={`${go} disabled:opacity-60`} />
                <Link href="/proof" className={quiet}>See the proof</Link>
                <p className="w-full pt-1 text-[14px] text-white/85">Free test money. No wallet? Pick Instant account.</p>
              </>
            ) : (
              <>
                <Link href={`/exit?amount=${shares}`} className={next === 2 ? quiet : go}>Sell shares</Link>
                <Link href="/earn" className={next === 2 ? go : quiet}>Buy shares</Link>
                {ebb.usdc > 0 && <SendButton className={quiet} />}
              </>
            )}
          </div>
        </div>
      </div>

      {ebb.ready && !ebb.connected && <Idea shares={shares} q={q} now={now} />}
      {ebb.connected && (ebb.counted || ebb.empty) && next >= 0 && (
        <section aria-label="Try it in three steps" className={`transition-opacity duration-300 ${ebb.ready ? "" : "opacity-0"}`}>
          <ol className="grid gap-x-8 gap-y-3 pt-5 md:grid-cols-3">
            {steps.map((step, i) => (
              <li key={step.title} aria-current={i === next ? "step" : undefined} className="flex items-start gap-3">
                <span className={`tabular grid size-7 shrink-0 place-items-center rounded-full text-[14px] font-medium ${step.done ? "bg-aqua text-ink" : i === next ? "bg-brand text-white" : "border border-white/45 text-white/85"}`}>
                  {step.done ? <CheckIcon size={16} strokeWidth={2.8} /> : i + 1}
                </span>
                <span className="min-w-0 pt-0.5">
                  <span className={`block text-[15px] ${i === next ? "font-medium" : "text-muted"}`}>{step.title}{step.done && <span className="sr-only">, done</span>}</span>
                  {i === next && <span className="block pt-0.5 text-[14px] leading-[1.45] text-muted">{step.body}</span>}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
