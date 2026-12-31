"use client";

import { CheckIcon } from "@moebicon/pro/icons/check";
import Image from "next/image";
import Link from "next/link";
import { OpenAccount } from "@/components/app/open-account";
import { SendButton } from "@/components/app/payout";
import { Figures } from "@/components/app/ui";
import { money } from "@/lib/app/model";
import { useEbb } from "@/lib/app/store";
import { NAV } from "@/lib/site";

const button = "btn inline-flex min-h-12 items-center justify-center rounded-[14px] px-5 text-[15px] font-medium text-white";
const go = `${button} btn-brand bg-brand hover:bg-brand-hover`;
const quiet = `${button} btn-glass bg-white/12 hover:bg-white/20`;

/** The first thing on Home, open on the page: what Ebb does or what you hold, then the one thing to do next.
 *  The three steps tick themselves off from what the visitor really did, and leave once all are done. */
export function Banner() {
  const ebb = useEbb();
  const did = (side: "sell" | "buy") => ebb.orders.some((o) => o.side === side) || ebb.trades.some((t) => t.side === side);
  const steps = [
    {
      title: ebb.empty ? "Add testnet funds" : "Connect a wallet",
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
              <h1 className="display max-w-[12ch] text-[clamp(44px,6vw,76px)]">Sell fund shares, any day</h1>
              <p className="max-w-[40ch] pt-4 text-[17px] leading-[1.5] text-white/85">People leave and join the same fund every day, and both wait for it to open. Here they swap with each other now.</p>
            </header>
          ) : (
            <>
              <header>
                <h1 className="text-[16px] text-muted">Your account</h1>
                <p className="tabular pt-1.5 text-[clamp(50px,7vw,88px)] font-light leading-none tracking-[-0.05em]">${money(ebb.allShares * NAV + ebb.usdc, 0)}</p>
              </header>
              <Figures items={[["Shares in all funds", money(ebb.allShares, 0)], ["Digital dollars", `${money(ebb.usdc, 0)} USDC`], ["Orders waiting", String(ebb.orders.length)]]} />
            </>
          )}
          <div className="flex flex-wrap gap-2.5">
            {start ? (
              <>
                <OpenAccount className={`${go} disabled:opacity-60`} />
                <Link href="/proof" className={quiet}>See the proof</Link>
              </>
            ) : (
              <>
                <Link href="/exit?amount=10000" className={next === 2 ? quiet : go}>Sell shares</Link>
                <Link href="/earn" className={next === 2 ? go : quiet}>Buy shares</Link>
                {ebb.usdc > 0 && <SendButton className={quiet} />}
              </>
            )}
          </div>
        </div>
      </div>

      {next >= 0 && (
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
