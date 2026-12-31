"use client";

import { useRef, useState } from "react";
import { BlurText } from "@/components/motion/text";
import { useScroll } from "@/components/motion/smooth-scroll";
import { TideEdge } from "@/components/motion/tide-edge";
import { Button } from "@/components/ui/primitives";
import { gsap, MOTION_OK, PINNED, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { links } from "@/lib/site";
import { useMedia } from "@/lib/use-media";
import { ExitWidget } from "./exit-widget";

const steps = [
  { title: "Say how much", body: "Ebb looks up the fund’s price and when the fund opens next." },
  { title: "See who buys", body: "People who want the fund go first and pay full price. The rest goes to trading firms at a small discount, or to the fund itself when it opens." },
  { title: "Confirm once", body: "One signature covers the sale and the payout. Everything happens, or nothing moves." },
  { title: "Your USDC arrives", body: "It is yours, with nothing to repay. Have it paid on Stellar, Base, Ethereum or four other networks." },
];

/** The scroll walks through one exit. On small screens it plays by itself once,
 *  and the buttons step through it. */
export function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<ScrollTrigger | null>(null);
  const autoplay = useRef<gsap.core.Timeline | null>(null);
  const [step, setStep] = useState(0);
  const pinned = useMedia(PINNED);
  const { scrollTo } = useScroll();

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(PINNED, () => {
        const range = { trigger: track.current, start: "top top", end: "bottom bottom" };
        pin.current = ScrollTrigger.create({
          ...range,
          onUpdate: (self) => setStep(Math.min(3, Math.floor(self.progress * 4))),
        });
        gsap.fromTo("[data-progress]", { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { ...range, scrub: true } });
        return () => (pin.current = null);
      });
      mm.add(`not all and ${PINNED}`, () => {
        if (!matchMedia(MOTION_OK).matches) return;
        const tl = gsap.timeline({ scrollTrigger: { trigger: "[data-stage]", start: "top 45%", once: true } });
        [1, 2, 3].forEach((i) => tl.call(() => setStep(i), [], i * 1.9));
        autoplay.current = tl;
      });
    },
    { scope: ref },
  );

  const goTo = (next: number) => {
    autoplay.current?.kill();
    const st = pin.current;
    if (st) scrollTo(st.start + ((st.end - st.start) * (next + 0.5)) / 4);
    else setStep(next);
  };

  return (
    <section ref={ref} id="how" className="relative bg-ink text-white">
      <TideEdge color="var(--color-ink)" />
      <div ref={track} className="relative pin:h-[calc(340*var(--svh))]">
        {/* Anchor for the demo: the start of the pinned walk, or the widget itself on small screens. */}
        {pinned && <span id="exit-demo" className="absolute top-0" />}
        <div className="shell grid gap-12 py-20 pin:sticky pin:top-0 pin:h-[calc(100*var(--svh))] pin:grid-cols-[minmax(0,1fr)_minmax(0,1.62fr)] pin:items-center pin:gap-12 pin:pb-6 pin:pt-[88px]">
          <div className="flex flex-col gap-[clamp(18px,3*var(--svh),32px)]">
            <BlurText className="display text-[clamp(38px,min(3.6*var(--vw),7.2*var(--svh)),54px)]">Sell your shares in four steps.</BlurText>
            <p className="max-w-[46ch] text-[16px] leading-[1.55] text-white/70">
              You get USDC, a digital dollar. Your shares stay in your wallet until a buyer is there, and Ebb keeps nothing but its fee.
            </p>
            <div className="relative pl-6">
              <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 rounded-full bg-white/15" />
              <span aria-hidden data-progress className="absolute inset-y-0 left-0 hidden w-0.5 origin-top rounded-full bg-aqua pin:block" />
              <ol>
                {steps.map((item, i) => (
                  <li key={item.title}>
                    <button
                      type="button"
                      aria-current={step === i ? "step" : undefined}
                      onClick={() => goTo(i)}
                      className={`block w-full rounded-lg py-2.5 text-left transition-colors duration-500 ${step === i ? "text-white" : "text-white/55 hover:text-white/85"}`}
                    >
                      <span className="text-[clamp(18px,1.4vw,20px)] tracking-[-0.02em]">{item.title}</span>
                      <span
                        className={`grid transition-[grid-template-rows,opacity] duration-600 ease-ebb ${step === i ? "" : "pin:grid-rows-[0fr] pin:opacity-0"}`}
                      >
                        <span className="overflow-hidden">
                          <span className="block max-w-[44ch] pt-1.5 text-[15px] leading-[1.5] text-white/70">{item.body}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button href={links.testSale} arrow>
                Try a sale
              </Button>
              <Button href={links.protocol} variant="outline">
                See how prices work
              </Button>
            </div>
          </div>
          <div id={pinned ? undefined : "exit-demo"} className="min-w-0">
            <ExitWidget step={step} goTo={goTo} />
          </div>
        </div>
      </div>
    </section>
  );
}
