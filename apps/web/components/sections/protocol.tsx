"use client";

import { type PointerEvent, type ReactNode } from "react";
import { TideBids } from "@/components/sections/match-art";
import { Compliance, PricingChart, Route, Sdk } from "@/components/sections/protocol-art";

function Card({ title, body, planned, className = "", children }: { title: string; body: string; planned?: boolean; className?: string; children: ReactNode }) {
  // A soft light follows the pointer across the card.
  const glow = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const scale = box.width / event.currentTarget.offsetWidth;
    event.currentTarget.style.setProperty("--x", `${(event.clientX - box.left) / scale}px`);
    event.currentTarget.style.setProperty("--y", `${(event.clientY - box.top) / scale}px`);
  };
  return (
    <article data-card onPointerMove={glow} className={`spotlight flex min-w-0 flex-col justify-between gap-9 rounded-card border border-line bg-white p-6 sm:p-8 ${className}`}>
      <div className="flex flex-1 flex-col justify-center">{children}</div>
      <div className="flex flex-col gap-2">
        <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-[22px] tracking-[-0.03em]">
          {title}
          {planned && <span className="text-[13px] font-medium tracking-normal text-[#8a4b08]">Planned, not built yet</span>}
        </h3>
        <p className="max-w-[56ch] text-[15px] leading-[1.55] text-muted">{body}</p>
      </div>
    </article>
  );
}

export function Protocol() {
  return (
    <section id="protocol" data-offset="96" className="on-paper relative">
      <div data-lift className="bg-paper">
      <div className="shell section-pad flex flex-col gap-14 motion-safe:pt-[clamp(56px,6vw,88px)]">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
          <h2 className="display text-[clamp(38px,4.45vw,64px)] text-text lg:max-w-[760px]">What if there are not enough buyers?</h2>
          <p className="max-w-[46ch] text-[clamp(16px,1.25vw,18px)] leading-[1.55] text-muted lg:w-[420px]">
            People who want the fund always go first, at full price. If they can’t take everything, trading firms can buy the rest at a small
            discount.
          </p>
        </div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-6">
          <Card
            className="md:col-span-2 lg:col-span-4"
            title="The smallest discount wins"
            body="Trading firms compete for what is left. They ask for less as the weekend passes, and can overtake each other."
          >
            <TideBids />
          </Card>
          <Card
            className="lg:col-span-2"
            title="Less wait, less discount"
            body="It is biggest on Friday evening, when the wait is longest, and shrinks by itself until the fund opens."
          >
            <PricingChart />
          </Card>
          <Card className="lg:col-span-2" title="Checked every time" body="Both people and the fund’s price are checked before anything moves.">
            <Compliance />
          </Card>
          <Card
            className="lg:col-span-2"
            title="Get paid where you want"
            body="Keep the USDC on Stellar, or send it on to Base, another network, once the sale is done. Circle’s own bridge carries it."
          >
            <Route />
          </Card>
          <Card
            planned
            className="lg:col-span-2"
            title="Built into other apps"
            body="A few lines of code will let a wallet or a fund’s own site offer the same sale."
          >
            <Sdk />
          </Card>
        </div>
      </div>
      </div>
    </section>
  );
}
