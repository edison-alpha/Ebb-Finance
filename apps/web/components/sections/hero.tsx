"use client";

import { type ReactNode, useRef } from "react";
import { CoinFlow } from "@/components/art/art";
import { BlurText } from "@/components/motion/text";
import { Button, Dot } from "@/components/ui/primitives";
import { DESKTOP, gsap, introDelay, MOTION_OK, useGSAP } from "@/lib/gsap";
import { useIssuerClock } from "@/lib/issuer-clock";
import { quoteAt } from "@/lib/app/model";
import { demoBids, links, market, usd } from "@/lib/site";

const COINS_PER_EXIT = 8;
// What 10,000 shares bring on a Friday evening, with the demo's bids.
const RECEIVED = quoteAt(10_000, demoBids, 88 / 24).out;

function StoryTag({ dot, children }: { dot: string; children: ReactNode }) {
  return (
    <div
      data-tag
      className="tabular flex items-center gap-2.5 whitespace-nowrap text-[14px] text-white/85 sm:text-[15px]"
    >
      <Dot className={dot} />
      <span>{children}</span>
    </div>
  );
}

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const received = useRef<HTMLSpanElement>(null);
  const clock = useIssuerClock();

  // Eight landed coins make one full exit; then the count starts over.
  const count = useRef({ landed: 0, shown: 0 });
  const onLand = () => {
    const c = count.current;
    if (c.landed === COINS_PER_EXIT) c.landed = c.shown = 0;
    c.landed++;
    gsap.to(c, {
      shown: (RECEIVED / COINS_PER_EXIT) * c.landed,
      duration: 0.6,
      overwrite: true,
      onUpdate: () => {
        if (received.current) received.current.textContent = usd(c.shown);
      },
    });
  };

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.from("[data-tag]", { opacity: 0, y: 16, delay: 1 + introDelay(), stagger: 0.5 });
        gsap.from("[data-rise]", { opacity: 0, y: 24, filter: "blur(10px)", delay: 0.9 + introDelay(), stagger: 0.1, clearProps: "opacity,transform,filter" });
        // Leaving the hero: the scene sinks and goes out of focus.
        gsap.to("[data-art]", {
          yPercent: 14,
          filter: "blur(10px)",
          ease: "power2.in",
          scrollTrigger: { trigger: ref.current, start: "top top", end: "bottom 20%", scrub: true },
        });
      });
      // The first line goes under with the tide. The second one stays.
      mm.add(`${DESKTOP} and ${MOTION_OK}`, () => {
        gsap.to("[data-closes]", {
          y: 90,
          opacity: 0,
          filter: "blur(18px)",
          ease: "power1.in",
          scrollTrigger: { trigger: ref.current, start: "top top", end: "55% top", scrub: 0.5 },
        });
      });
      // On phones the picture is wider than the screen; scrolling pans to the bowl.
      mm.add("(max-width: 739px)", () => {
        const pan = ref.current!.querySelector<HTMLElement>("[data-pan]")!;
        gsap.fromTo(
          pan,
          { x: 0 },
          {
            x: () => document.documentElement.clientWidth - pan.offsetWidth,
            ease: "none",
            scrollTrigger: { trigger: ref.current, start: "top top", end: "+=360", scrub: 0.4, invalidateOnRefresh: true },
          },
        );
      });
    },
    { scope: ref },
  );

  // On desktop the copy lives inside the scene, under the coins' arc. Everything
  // hangs off --w, the picture's width: positions below are fractions of it.
  return (
    <section
      ref={ref}
      className="grain relative isolate overflow-clip bg-ultra text-white lg:h-(--hh) lg:[--hh:clamp(560px,100*var(--svh)-32px,72*var(--vw))] lg:[--top:calc(60px+(var(--hh)-130px-var(--w)*.343)*.62)] lg:[--w:min(120*var(--vw),calc((var(--hh)-130px)*2.917))]"
    >
      <div data-art className="relative pt-9 lg:absolute lg:left-1/2 lg:top-(--top) lg:w-(--w) lg:-translate-x-1/2 lg:pt-0">
        <div data-pan className="aspect-[1440/617] w-[max(100%,740px)] max-lg:-mb-10 lg:w-full">
          {/* Fades into the section's own grain on every side. */}
          <div className="size-full [mask-composite:intersect] [mask-image:linear-gradient(transparent,#000_16%,#000_62%,transparent_98%),linear-gradient(90deg,transparent,#000_3%,#000_97%,transparent)]">
            <CoinFlow onLand={onLand} />
          </div>
        </div>
      </div>

      <div className="shell relative pt-6 lg:absolute lg:left-1/2 lg:top-[calc(var(--top)+var(--w)*.176)] lg:m-0 lg:w-auto lg:max-w-none lg:-translate-x-1/2 lg:p-0 lg:text-center">
        <h1 className="text-[clamp(32px,10vw,84px)] leading-none tracking-[-0.05em] lg:whitespace-nowrap lg:text-[calc(var(--w)*.05)]">
          <span data-closes className="block">
            <BlurText as="div" when="load" delay={0.35}>
              You wait for the fund.
            </BlurText>
          </span>
          <BlurText as="div" when="load" delay={0.75}>
            So does your buyer.
          </BlurText>
        </h1>
        <div data-rise className="mt-5 flex flex-col gap-5 lg:mt-[clamp(12px,2.2*var(--svh),24px)] lg:items-center lg:gap-[clamp(14px,2.2*var(--svh),22px)]">
          <p className="max-w-[42ch] text-balance text-[clamp(17px,1.35vw,20px)] font-light leading-[1.45] text-white/85 lg:max-w-[66ch]">
            People leave and join the same fund every day, and both wait for it to open. Ebb lets them swap now, at full price. What no buyer takes, the fund pays for when it opens. In real BENJI orders, {market.overlapped} of {market.sellers} waiting sellers had a buyer waiting too.
          </p>
          <div className="flex flex-wrap gap-2.5 max-sm:*:flex-1 max-sm:*:px-4">
            <Button href={links.testSale} arrow>
              Try a sale
            </Button>
            <Button href={links.live} variant="outline">
              See who is waiting
            </Button>
          </div>
        </div>
      </div>

      <div className="shell relative flex flex-wrap justify-between gap-x-8 gap-y-2 pb-10 pt-7 lg:absolute lg:inset-x-0 lg:bottom-0 lg:pb-10 lg:pt-0">
        <StoryTag dot={clock?.open ? "bg-aqua" : "bg-amber"}>
          {clock ? (
            <>
              Fund {!clock.open && <span className="max-sm:hidden">closed, </span>}
              {clock.open ? "closes" : "opens"} {clock.at} WIB
              <span className={`ml-2.5 font-medium ${clock.open ? "text-aqua" : "text-amber"}`}>
                {Number(clock.days) > 0 && `${Number(clock.days)}d `}
                {clock.hours}:{clock.minutes}:{clock.seconds}
              </span>
            </>
          ) : (
            "Fund hours"
          )}
        </StoryTag>
        <StoryTag dot="bg-aqua">
          Example sale{" "}
          <span className="font-medium text-aqua">
            +<span ref={received}>{usd(RECEIVED)}</span>
          </span>{" "}
          USDC
        </StoryTag>
      </div>
    </section>
  );
}
